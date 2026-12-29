import React from 'react';
import './CloudCurtain.css';

export type CloudCurtainMode = 'closed' | 'parting' | 'closing';

export interface CloudCurtainProps {
  mode: CloudCurtainMode;
  label?: string;
  progress?: number; // 0..100 optional
}

const CartoonCloudSvg: React.FC = () => (
  <svg
    className="cloud-puff-svg"
    viewBox="0 0 320 180"
    aria-hidden="true"
    focusable="false"
  >
    {/* Outer cel-shaded cartoon cloud silhouette (non-symmetric) */}
    <path
      d="M 46 146 C 22 146 10 128 14 108 C 18 89 36 80 54 83 C 58 51 88 26 124 27 C 149 28 168 41 178 58 C 190 42 212 34 234 40 C 259 47 274 70 272 95 C 292 98 306 113 304 130 C 302 146 286 154 266 154 C 234 155 204 152 172 154 C 130 156 84 154 46 146 Z"
      fill="#fff6dc"
      stroke="#22150f"
      strokeWidth="5.5"
      strokeLinejoin="round"
    />
    {/* Warm parchment underside cel shadow */}
    <path
      d="M 22 126 C 34 142 64 147 104 146 C 146 145 190 148 232 146 C 266 145 290 139 299 124 C 300 139 287 151 266 151 C 234 152 204 149 172 151 C 130 153 84 151 46 143 C 30 141 22 134 22 126 Z"
      fill="#ebd6ad"
    />
    {/* Secondary mid-right puff shadow tuck */}
    <path
      d="M 188 94 C 204 82 228 84 242 97 C 228 96 206 96 188 94 Z"
      fill="#ebd6ad"
    />
    {/* Sunlit golden top-left rim highlights */}
    <path
      d="M 67 74 C 76 47 102 33 130 35 C 147 36 160 44 168 55 C 154 46 138 42 120 43 C 96 44 77 56 67 74 Z"
      fill="#ffe49e"
    />
    <path
      d="M 189 57 C 201 44 221 41 238 48 C 250 53 259 63 263 75 C 252 62 238 55 222 53 C 209 52 198 54 189 57 Z"
      fill="#ffe49e"
    />
  </svg>
);

const BANK_PUFF_CLASSES = ['cloud-puff-1', 'cloud-puff-2', 'cloud-puff-3', 'cloud-puff-4'] as const;

export const CloudCurtain: React.FC<CloudCurtainProps> = ({
  mode,
  label,
  progress,
}) => {
  const showStatus =
    mode !== 'parting' && (label !== undefined || progress !== undefined);
  const clampedProgress =
    progress !== undefined ? Math.max(0, Math.min(100, Math.round(progress))) : undefined;

  return (
    <div
      className={`cloud-reveal-overlay is-${mode}`}
      aria-hidden={mode === 'parting' ? 'true' : undefined}
    >
      <div className="cloud-curtain-backdrop" />
      <div className="cloud-bank cloud-bank-left">
        {BANK_PUFF_CLASSES.map((cls) => (
          <div key={`l-${cls}`} className={`cloud-puff-wrap ${cls}`}>
            <CartoonCloudSvg />
          </div>
        ))}
      </div>
      <div className="cloud-bank cloud-bank-right">
        {BANK_PUFF_CLASSES.map((cls) => (
          <div key={`r-${cls}`} className={`cloud-puff-wrap ${cls}`}>
            <CartoonCloudSvg />
          </div>
        ))}
      </div>
      {showStatus && (
        <div className="cloud-curtain-status" role="status" aria-live="polite">
          {label && <div className="cloud-curtain-label">{label}</div>}
          {clampedProgress !== undefined && (
            <div className="cloud-curtain-bar">
              <div
                className="cloud-curtain-bar-fill"
                style={{ width: `${clampedProgress}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
