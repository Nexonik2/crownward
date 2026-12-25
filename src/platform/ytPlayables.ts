import { createDefaultSave, parseAndMigrateSave, SaveDataV1 } from '../game/saveSchema';

interface YTGameSDK {
  IN_PLAYABLES_ENV?: boolean;
  game?: {
    firstFrameReady?: () => void;
    gameReady?: () => void;
    saveData?: (data: string) => Promise<void>;
    loadData?: () => Promise<string>;
  };
  engagement?: {
    sendScore?: (score: { value: number }) => Promise<void> | void;
  };
  system?: {
    isAudioEnabled?: () => boolean;
    onAudioEnabledChange?: (cb: (isAudioEnabled: boolean) => void) => () => void;
    onPause?: (cb: () => void) => () => void;
    onResume?: (cb: () => void) => () => void;
  };
}

declare global {
  interface Window {
    ytgame?: YTGameSDK;
    __CROWNWARD_YT_DEV__?: {
      simulatePause: () => void;
      simulateResume: () => void;
      simulateAudioChange: (enabled: boolean) => void;
      getStatus: () => {
        inPlayablesEnv: boolean;
        firstFrameSignaled: boolean;
        gameReadySignaled: boolean;
        hasLoadedData: boolean;
        ytAudioEnabled: boolean;
        systemPaused: boolean;
        lastSentScore: number;
      };
    };
  }
}

const LOCAL_SAVE_KEY = 'crownward_save_v1';
const MAX_SAVE_BYTES = 2.5 * 1024 * 1024; // Safety margin below YouTube's 3 MiB cap

class YTPlayablesBridge {
  private firstFrameSignaled = false;
  private gameReadySignaled = false;
  private hasLoadedData = false;
  private ytAudioEnabled = true;
  private systemPaused = false;
  private lastSentScore = -1;

  private audioListeners = new Set<(enabled: boolean) => void>();
  private pauseListeners = new Set<(paused: boolean) => void>();

  // Serialize save calls sequentially so concurrent updates never race
  private saveQueue: Promise<void> = Promise.resolve();
  private pendingSaveBeforeLoad: SaveDataV1 | null = null;

  private get sdk(): YTGameSDK | undefined {
    return typeof window !== 'undefined' ? window.ytgame : undefined;
  }

  public get inPlayablesEnv(): boolean {
    return Boolean(this.sdk?.IN_PLAYABLES_ENV);
  }

  public isAudioEnabled(): boolean {
    return this.ytAudioEnabled;
  }

  public isSystemPaused(): boolean {
    return this.systemPaused;
  }

  public onAudioChange(cb: (enabled: boolean) => void): () => void {
    this.audioListeners.add(cb);
    return () => this.audioListeners.delete(cb);
  }

  public onPauseChange(cb: (paused: boolean) => void): () => void {
    this.pauseListeners.add(cb);
    return () => this.pauseListeners.delete(cb);
  }

  public signalFirstFrameReady(): void {
    if (this.firstFrameSignaled) return;
    this.firstFrameSignaled = true;
    try {
      this.sdk?.game?.firstFrameReady?.();
    } catch {
      // Safe no-op outside YT Playables
    }
  }

  public signalGameReady(): void {
    if (this.gameReadySignaled) return;
    if (!this.hasLoadedData) {
      // Strict guard: never signal gameReady before save load completes
      return;
    }
    this.gameReadySignaled = true;
    try {
      this.sdk?.game?.gameReady?.();
    } catch {
      // Safe no-op outside YT Playables
    }
  }

  public async initAndLoadSave(): Promise<SaveDataV1> {
    const sdk = this.sdk;

    if (sdk?.system) {
      try {
        if (this.inPlayablesEnv) {
          if (typeof sdk.system.isAudioEnabled === 'function') {
            this.ytAudioEnabled = Boolean(sdk.system.isAudioEnabled());
          }
          sdk.system.onAudioEnabledChange?.((enabled: boolean) => {
            this.ytAudioEnabled = Boolean(enabled);
            this.audioListeners.forEach((fn) => fn(this.ytAudioEnabled));
          });
        }
        sdk.system.onPause?.(() => {
          this.systemPaused = true;
          this.pauseListeners.forEach((fn) => fn(true));
        });
        sdk.system.onResume?.(() => {
          this.systemPaused = false;
          this.pauseListeners.forEach((fn) => fn(false));
        });
      } catch {
        // Ignore host SDK listener errors outside container
      }
    }

    let rawData: string | null = null;
    try {
      if (this.inPlayablesEnv && typeof sdk?.game?.loadData === 'function') {
        rawData = await sdk.game.loadData();
      } else if (typeof localStorage !== 'undefined') {
        rawData = localStorage.getItem(LOCAL_SAVE_KEY);
      }
    } catch {
      rawData = null;
    }

    // Must flip hasLoadedData ONLY after loadData resolves
    this.hasLoadedData = true;

    const loaded = rawData ? parseAndMigrateSave(rawData) : createDefaultSave();

    if (this.pendingSaveBeforeLoad) {
      const queued = this.pendingSaveBeforeLoad;
      this.pendingSaveBeforeLoad = null;
      void this.saveProgress(queued);
    }

    if (import.meta.env.DEV && typeof window !== 'undefined') {
      window.__CROWNWARD_YT_DEV__ = {
        simulatePause: () => {
          this.systemPaused = true;
          this.pauseListeners.forEach((fn) => fn(true));
        },
        simulateResume: () => {
          this.systemPaused = false;
          this.pauseListeners.forEach((fn) => fn(false));
        },
        simulateAudioChange: (enabled: boolean) => {
          this.ytAudioEnabled = enabled;
          this.audioListeners.forEach((fn) => fn(enabled));
        },
        getStatus: () => ({
          inPlayablesEnv: this.inPlayablesEnv,
          firstFrameSignaled: this.firstFrameSignaled,
          gameReadySignaled: this.gameReadySignaled,
          hasLoadedData: this.hasLoadedData,
          ytAudioEnabled: this.ytAudioEnabled,
          systemPaused: this.systemPaused,
          lastSentScore: this.lastSentScore,
        }),
      };
    }

    return loaded;
  }

  public saveProgress(save: SaveDataV1): Promise<void> {
    if (!this.hasLoadedData) {
      // Never call saveData before loadData finishes
      this.pendingSaveBeforeLoad = save;
      return Promise.resolve();
    }

    const payload = JSON.stringify(save);
    if (new TextEncoder().encode(payload).length > MAX_SAVE_BYTES) {
      return Promise.resolve();
    }

    this.saveQueue = this.saveQueue.then(async () => {
      try {
        if (this.inPlayablesEnv && typeof this.sdk?.game?.saveData === 'function') {
          await this.sdk.game.saveData(payload);
        } else if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LOCAL_SAVE_KEY, payload);
        }
      } catch {
        // Avoid crashing gameplay on transient storage error
      }
    });

    return this.saveQueue;
  }

  public sendScore(score: number): void {
    const cleanScore = Math.max(0, Math.floor(score));
    if (cleanScore <= this.lastSentScore) return;
    this.lastSentScore = cleanScore;
    try {
      void this.sdk?.engagement?.sendScore?.({ value: cleanScore });
    } catch {
      // Safe no-op outside YT Playables
    }
  }
}

export const ytPlayables = new YTPlayablesBridge();
