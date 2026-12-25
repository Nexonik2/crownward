import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('raw-spritesheets/wireframes');
const W = 840;
const H = 1340;
const RIVER_TOP = 596;
const RIVER_BOTTOM = 680;
const RIVER_CENTER = 638;
const GATE_Y = 200;
const KEEP_Y = 1148;

const MAPS = [
  {
    id: 'elven_greatwood',
    title: 'ELVEN GREATWOOD (Symmetric 2-Lane)',
    bg: '#4d7340',
    road: '#b7976b',
    river: '#328ac2',
    bridges: [72, 72],
    crossroad: null,
    buffs: [null, null],
  },
  {
    id: 'spartan_sun_gorge',
    title: 'SPARTAN SUN-GORGE (Left Choke 42 / Right Flank 92)',
    bg: '#6d6b62',
    road: '#b8aa8f',
    river: '#2d7aa6',
    bridges: [42, 92],
    crossroad: null,
    buffs: [null, null],
  },
  {
    id: 'orc_war_marsh',
    title: 'ORC WAR-MARSH (Central Crossroads Plaza)',
    bg: '#4f7a68',
    road: '#c9b37c',
    river: '#2e93a8',
    bridges: [68, 68],
    crossroad: { y: 638, pull: 0.45 },
    buffs: [null, null],
  },
  {
    id: 'wizard_ember_spire',
    title: 'WIZARD EMBER-SPIRE (Left HASTE / Right WARD)',
    bg: '#3f4969',
    road: '#8691b5',
    river: '#346db8',
    bridges: [68, 68],
    crossroad: null,
    buffs: ['haste', 'ward'],
  },
];

function laneXAt(base, y, crossroad) {
  if (!crossroad) return base;
  const dist = Math.abs(y - crossroad.y);
  if (dist > 260) return base;
  const factor = 0.5 * (1 + Math.cos((dist / 260) * Math.PI));
  return base + (420 - base) * crossroad.pull * factor;
}

function buildLanePath(base, crossroad) {
  const pts = [];
  for (let y = GATE_Y; y <= KEEP_Y - 12; y += 24) {
    pts.push(`${laneXAt(base, y, crossroad).toFixed(1)},${y}`);
  }
  return `M ${pts.join(' L ')}`;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  for (const m of MAPS) {
    const bases = [240, 600];
    const lanePaths = bases
      .map((base, i) => {
        const w = Math.max(46, m.bridges[i]) * 2;
        const d = buildLanePath(base, m.crossroad);
        const buffStroke =
          m.buffs[i] === 'haste'
            ? `<path d="${d}" stroke="#59e5ff" stroke-width="6" stroke-dasharray="18 24" fill="none" />`
            : m.buffs[i] === 'ward'
            ? `<path d="${d}" stroke="#ffd966" stroke-width="6" stroke-dasharray="18 24" fill="none" />`
            : '';
        return `<path d="${d}" stroke="#2a1b14" stroke-width="${w + 10}" stroke-linecap="round" fill="none" />
                <path d="${d}" stroke="${m.road}" stroke-width="${w}" stroke-linecap="round" fill="none" />
                ${buffStroke}`;
      })
      .join('\n');

    const crossroadSvg = m.crossroad
      ? `<ellipse cx="420" cy="${m.crossroad.y}" rx="195" ry="168" fill="#2a1b14" />
         <ellipse cx="420" cy="${m.crossroad.y}" rx="178" ry="150" fill="${m.road}" />`
      : '';

    const bridgeSvg = bases
      .map((base, i) => {
        const cx = laneXAt(base, RIVER_CENTER, m.crossroad);
        const hw = m.bridges[i];
        return `<rect x="${cx - hw - 4}" y="${RIVER_TOP - 12}" width="${hw * 2 + 8}" height="${RIVER_BOTTOM - RIVER_TOP + 24}" fill="#8b6343" stroke="#2a1b14" stroke-width="4" rx="6" />
                <text x="${cx}" y="${RIVER_CENTER + 6}" font-family="sans-serif" font-size="16" font-weight="bold" fill="#fff" text-anchor="middle">BRIDGE ${hw * 2}px</text>`;
      })
      .join('\n');

    const buffLabels = bases
      .map((base, i) => {
        if (!m.buffs[i]) return '';
        const text = m.buffs[i] === 'haste' ? 'HASTE +20%' : 'WARD -15%';
        const col = m.buffs[i] === 'haste' ? '#59e5ff' : '#ffd966';
        return `<rect x="${base - 64}" y="772" width="128" height="32" rx="16" fill="#181c28" stroke="${col}" stroke-width="2" />
                <text x="${base}" y="793" font-family="sans-serif" font-size="14" font-weight="bold" fill="${col}" text-anchor="middle">${text}</text>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <rect width="${W}" height="${H}" fill="${m.bg}" />
      ${crossroadSvg}
      ${lanePaths}
      <rect x="0" y="${RIVER_TOP}" width="${W}" height="${RIVER_BOTTOM - RIVER_TOP}" fill="${m.river}" stroke="#2a1b14" stroke-width="4" />
      <text x="420" y="${RIVER_CENTER - 28}" font-family="sans-serif" font-size="13" font-weight="bold" fill="#e0f7ff" text-anchor="middle">RIVER BAND (y=${RIVER_TOP}..${RIVER_BOTTOM})</text>
      ${bridgeSvg}
      <rect x="140" y="68" width="560" height="148" fill="rgba(220,60,60,0.42)" stroke="#ff6b6b" stroke-width="4" rx="12" />
      <text x="420" y="150" font-family="sans-serif" font-size="22" font-weight="bold" fill="#fff" text-anchor="middle">ENEMY GATE FOOTPRINT</text>
      <rect x="324" y="1026" width="192" height="192" fill="rgba(70,150,255,0.42)" stroke="#7cc4ff" stroke-width="4" rx="12" />
      <text x="420" y="1128" font-family="sans-serif" font-size="20" font-weight="bold" fill="#fff" text-anchor="middle">KEEP FOOTPRINT</text>
      <rect x="94" y="690" width="652" height="378" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="3" stroke-dasharray="10 8" />
      <text x="420" y="965" font-family="sans-serif" font-size="16" font-weight="bold" fill="rgba(255,255,255,0.85)" text-anchor="middle">PLAYER DEPLOY ZONE (y=690..1068)</text>
      ${buffLabels}
      <rect x="16" y="14" width="${W - 32}" height="40" rx="8" fill="rgba(0,0,0,0.65)" />
      <text x="420" y="40" font-family="sans-serif" font-size="18" font-weight="bold" fill="#ffd54f" text-anchor="middle">${m.title}</text>
    </svg>`;

    const outPath = path.join(OUT_DIR, `wireframe_${m.id}.png`);
    await sharp(Buffer.from(svg)).png().toFile(outPath);
    console.log(`Rendered ${outPath} (${W}x${H})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
