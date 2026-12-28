import React, { useEffect } from 'react';
import { GameIcon } from './GameIcon';

interface HowToPlayModalProps {
  onClose: () => void;
  canReplayTutorial?: boolean;
  onReplayTutorial?: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: 'pointer' as const,
    title: 'Deploy & Lanes',
    desc: 'Mana refills automatically. Drag cards onto your side of the bridge (or tap a card, then tap the lane). Early waves open one lane first before unlocking both.',
  },
  {
    icon: 'swords' as const,
    title: 'Free Hero Skill & Gate Breaker',
    desc: "Your Commander's skill costs 0 Mana (Space / Q) and auto-aims at the densest pack. Smash the Enemy Gate to clear a wave early for +25% bonus loot — Boss waves shield the Gate until the Boss falls.",
  },
  {
    icon: 'chest' as const,
    title: 'Royal Decrees & World Unlocks',
    desc: 'Pick 1 Royal Decree after every wave to stack run-long power. Bosses arrive every 10 waves with War Chests & checkpoints; reach Wave 20 to unlock the next World, Faction & Commander.',
  },
  {
    icon: 'keep' as const,
    title: 'Citadel Upgrades & 2/4/6 Synergies',
    desc: 'Spend Coins, Wood, Stone & Gems in the Citadel to upgrade buildings (unlocking new slots at Keep Lv.2 & Lv.3) and build 2, 4, or 6 cards of a Faction for synergy tiers.',
  },
];

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  onClose,
  canReplayTutorial = false,
  onReplayTutorial,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 62 }}
      onClick={onClose}
    >
      <div
        className="modal-card howto-modal-card"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="How to Play"
      >
        <div className="modal-header">
          <h2
            className="title-serif"
            style={{
              color: 'var(--gold)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <GameIcon id="scroll" size={22} /> How to Play
          </h2>
          <button
            type="button"
            className="btn btn-icon btn-close"
            aria-label="Close How to Play"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-scroll-body">
          <div className="howto-card-list">
            {GUIDE_ITEMS.map((item) => (
              <div key={item.title} className="howto-card">
                <div className="howto-card-icon">
                  <GameIcon id={item.icon} size={24} />
                </div>
                <div className="howto-card-copy">
                  <div className="howto-card-title">{item.title}</div>
                  <div className="howto-card-desc">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-footer howto-modal-footer">
          {canReplayTutorial && onReplayTutorial && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onReplayTutorial();
                onClose();
              }}
            >
              Replay Tutorial
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={onClose}
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
