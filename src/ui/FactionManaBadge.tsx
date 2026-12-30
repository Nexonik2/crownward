import React, { useId } from 'react';
import { FactionId } from '../game/saveSchema';

export interface FactionManaBadgeProps {
  faction: FactionId;
  cost: number;
  size?: number;
  className?: string;
}

const FACTION_GRADIENTS: Record<FactionId, { top: string; bottom: string }> = {
  crownward: { top: '#78c6ff', bottom: '#2476dc' },
  sylvan: { top: '#5ee8b6', bottom: '#179d6c' },
  solar: { top: '#ffd666', bottom: '#cf8915' },
  orcs: { top: '#e47259', bottom: '#96301d' },
  pyre: { top: '#cbb0ff', bottom: '#7e4df2' },
};

const TEXT_POS: Record<FactionId, { x: number; y: number }> = {
  crownward: { x: 14, y: 18.4 },
  sylvan: { x: 14, y: 14.2 },
  solar: { x: 14, y: 14 },
  orcs: { x: 14, y: 14 },
  pyre: { x: 13.8, y: 18.0 },
};

const SILHOUETTE_PATHS: Record<FactionId, string> = {
  // Widened 3-peak Crown with deeper V-notches
  crownward:
    'M 3.8 24.0 Q 14.0 25.6 24.2 24.0 L 25.2 10.4 L 19.2 15.8 L 14.0 6.2 L 8.8 15.8 L 2.8 10.4 Z',
  // Rotated organic diagonal Leaf (stem removed, centered inside 28x28)
  sylvan:
    'M 23.8 4.2 C 16.4 3.2 9.4 6.2 5.8 11.8 C 3.3 15.8 3.6 20.6 5.4 22.6 C 7.4 24.4 12.2 24.7 16.2 22.2 C 21.8 18.6 24.8 11.6 23.8 4.2 Z',
  // Symmetric 8-ray Sunburst centered at (14, 14)
  solar:
    'M 14.0 1.5 L 17.3 6.1 L 22.8 5.2 L 21.9 10.7 L 26.5 14.0 L 21.9 17.3 L 22.8 22.8 L 17.3 21.9 L 14.0 26.5 L 10.7 21.9 L 5.2 22.8 L 6.1 17.3 L 1.5 14.0 L 6.1 10.7 L 5.2 5.2 L 10.7 6.1 Z',
  // Sweeping curved crescent Crossed Double-Axe centered at (14, 14)
  orcs:
    'M 10.4 7.5 Q 14.0 6.0 17.6 7.5 Q 20.2 6.8 22.8 3.3 C 26.9 8.8 26.9 19.2 22.8 24.7 Q 20.2 21.2 17.6 20.2 Q 14.0 22.0 10.4 20.2 Q 7.8 21.2 5.2 24.7 C 1.1 19.2 1.1 8.8 5.2 3.3 Q 7.8 6.8 10.4 7.5 Z',
  // Asymmetric S-curve roaring Flame (left-hooking peak, single sharp lower-right tongue, rounded belly)
  pyre:
    'M 11.4 1.8 C 14.6 4.6 18.0 8.6 17.2 13.6 Q 19.8 11.8 22.0 9.4 C 24.4 13.8 24.0 19.8 20.4 23.2 C 18.0 25.4 15.8 26.2 13.6 26.2 C 8.0 26.2 4.3 22.6 4.2 17.5 C 4.0 12.0 12.8 7.5 11.4 1.8 Z',
};

const CROWN_PEARLS: ReadonlyArray<{ cx: number; cy: number; r: number }> = [
  { cx: 2.9, cy: 9.2, r: 2.0 },
  { cx: 14.0, cy: 4.8, r: 2.3 },
  { cx: 25.1, cy: 9.2, r: 2.0 },
];

const ORC_HANDLE_STUBS: ReadonlyArray<string> = [
  '9.4,8.2 8.2,4.6 10.6,3.8 11.8,7.4',
  '18.6,8.2 19.8,4.6 17.4,3.8 16.2,7.4',
  '9.8,19.4 7.3,24.4 9.9,25.5 12.2,20.5',
  '18.2,19.4 20.7,24.4 18.1,25.5 15.8,20.5',
];

const PYRE_INNER_FLAME_PATH =
  'M 13.6 12.0 C 15.2 14.6 16.4 16.6 15.8 18.8 Q 17.4 17.4 18.4 15.8 C 19.4 18.6 18.8 22.0 16.6 23.6 C 15.2 24.5 13.8 24.8 12.2 24.6 C 9.4 24.0 8.2 21.4 8.8 18.6 C 9.4 15.8 11.8 13.8 13.6 12.0 Z';

export const FactionManaBadge: React.FC<FactionManaBadgeProps> = ({
  faction,
  cost,
  size = 23,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `fmb-grad-${faction}-${uid}`;
  const grad = FACTION_GRADIENTS[faction];
  const pos = TEXT_POS[faction];
  const fontSize = cost >= 10 ? 11 : 12.8;

  return (
    <svg
      viewBox="0 0 28 28"
      width={size}
      height={size}
      aria-hidden="true"
      data-faction={faction}
      className={`faction-mana-badge ${className}`.trim()}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={grad.top} />
          <stop offset="100%" stopColor={grad.bottom} />
        </linearGradient>
      </defs>
      {faction === 'orcs' &&
        ORC_HANDLE_STUBS.map((pts, idx) => (
          <polygon
            key={idx}
            points={pts}
            fill="#8b5a2b"
            stroke="#1a110e"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        ))}
      <path
        d={SILHOUETTE_PATHS[faction]}
        fill={`url(#${gradId})`}
        stroke="#1a110e"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {faction === 'crownward' &&
        CROWN_PEARLS.map((p, idx) => (
          <circle
            key={idx}
            cx={p.cx}
            cy={p.cy}
            r={p.r}
            fill={`url(#${gradId})`}
            stroke="#1a110e"
            strokeWidth="1.6"
          />
        ))}
      {faction === 'pyre' && (
        <path
          d={PYRE_INNER_FLAME_PATH}
          fill="#e2d1ff"
          fillOpacity="0.32"
        />
      )}
      <text
        x={pos.x}
        y={pos.y}
        dy="0.35em"
        textAnchor="middle"
        fill="#ffffff"
        stroke="#1a110e"
        strokeWidth="2.6"
        paintOrder="stroke"
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      >
        {cost}
      </text>
    </svg>
  );
};
