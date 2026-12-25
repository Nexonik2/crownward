import React from 'react';

export const WEBP_ICON_IDS = [
  'coins',
  'wood',
  'stone',
  'gems',
  'trophy',
  'mana',
  'keep',
  'gate',
  'swords',
  'shield',
  'wave',
  'boss',
  'cards',
  'map',
  'scroll',
  'crown',
  'axe',
  'leaf',
  'sun',
  'flame',
  'bow',
  'target',
  'bomb',
  'keg',
  'spark',
  'ice',
  'bolt',
  'blast',
  'chest',
  'feather',
  'gauntlet',
  'phoenix',
  'spyglass',
  'paw',
  'heal_gold',
  'heal_green',
  'feast',
  'hammer',
  'dawn_cross',
  'gear',
  'hourglass',
  'heart',
  'flag',
  'radius',
  'lock',
  'unlock',
  'warning',
  'pointer',
] as const;

export const SVG_ICON_IDS = [
  'audio_on',
  'audio_off',
  'pause',
  'palette',
] as const;

export type WebpGameIconId = (typeof WEBP_ICON_IDS)[number];
export type SvgGameIconId = (typeof SVG_ICON_IDS)[number];
export type GameIconId = WebpGameIconId | SvgGameIconId;

const WEBP_ICON_SET: ReadonlySet<string> = new Set(WEBP_ICON_IDS);

export interface GameIconProps {
  id: GameIconId;
  size?: number;
  className?: string;
}

const INK = '#2a1d17';

function renderSvgBody(id: SvgGameIconId): React.ReactNode {
  switch (id) {
    case 'audio_on':
      return (
        <>
          <path
            d="M4 9.5h3.8L12.5 5.5v13L7.8 14.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"
            fill="#f4c542"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M15.8 9.2a4 4 0 0 1 0 5.6M18.4 6.8a7.4 7.4 0 0 1 0 10.4"
            fill="none"
            stroke="#fff0b3"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </>
      );
    case 'audio_off':
      return (
        <>
          <path
            d="M4 9.5h3.8L12.5 5.5v13L7.8 14.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"
            fill="#b6a994"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 9.2l5 5.6M20.5 9.2l-5 5.6"
            fill="none"
            stroke="#ff6b57"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </>
      );
    case 'pause':
      return (
        <>
          <rect
            x="5.5"
            y="4.5"
            width="4.8"
            height="15"
            rx="1.6"
            fill="#f4c542"
            stroke={INK}
            strokeWidth="1.9"
          />
          <rect
            x="13.7"
            y="4.5"
            width="4.8"
            height="15"
            rx="1.6"
            fill="#f4c542"
            stroke={INK}
            strokeWidth="1.9"
          />
        </>
      );
    case 'palette':
      return (
        <>
          <path
            d="M12 3.5a8.5 8.5 0 0 0 0 17c1.6 0 2.6-1 2.6-2.2 0-.6-.2-1.1-.5-1.6-.4-.6 0-1.4.8-1.4h1.7a3.9 3.9 0 0 0 3.9-3.9c0-4.4-3.8-7.9-8.5-7.9Z"
            fill="#dfc496"
            stroke={INK}
            strokeWidth="1.9"
          />
          <circle cx="8.2" cy="10.2" r="1.4" fill="#e85348" />
          <circle cx="11.6" cy="7.5" r="1.4" fill="#ffd54f" />
          <circle cx="15.5" cy="9.2" r="1.4" fill="#4aa8ff" />
          <circle cx="8.8" cy="14.6" r="1.4" fill="#4fd18a" />
        </>
      );
  }
}

export const GameIcon: React.FC<GameIconProps> = ({ id, size = 18, className }) => {
  if (WEBP_ICON_SET.has(id)) {
    return (
      <img
        src={`./sprites/icon_${id}.webp`}
        width={size}
        height={size}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={className ? `game-icon ${className}` : 'game-icon'}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className={className ? `game-icon game-icon-svg ${className}` : 'game-icon game-icon-svg'}
      style={{ width: size, height: size }}
    >
      {renderSvgBody(id as SvgGameIconId)}
    </svg>
  );
};
