#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_PATH = path.resolve('raw-spritesheets/wireframes/wireframe_citadel_hub.png');
const W = 840;
const H = 1340;

// Pure geometric layout guide — ZERO text so Nano Banana never hallucinates letters onto terrain.
const PADS = {
  // North Crown Terrace (elevated)
  keep: { cx: 420, cy: 315, rx: 115, ry: 68 },
  spire: { cx: 168, cy: 368, rx: 74, ry: 46 },
  forge: { cx: 672, cy: 368, rx: 74, ry: 46 },
  // Mid-Town Square
  warCollege: { cx: 190, cy: 628, rx: 74, ry: 46 },
  treasury: { cx: 420, cy: 688, rx: 74, ry: 46 },
  masons: { cx: 650, cy: 628, rx: 74, ry: 46 },
  // Connected Faction Hall Promenade (5 alcoves)
  crownward: { cx: 255, cy: 862, rx: 60, ry: 38 },
  orcs: { cx: 585, cy: 862, rx: 60, ry: 38 },
  sylvan: { cx: 145, cy: 1032, rx: 60, ry: 38 },
  solar: { cx: 420, cy: 1052, rx: 60, ry: 38 },
  pyre: { cx: 695, cy: 1032, rx: 60, ry: 38 },
};

const ROADS = [
  // Upper curved terrace links from Spire & Forge into North Crown Keep terrace
  'M 168 368 C 235 340, 290 322, 330 322',
  'M 672 368 C 605 340, 550 322, 510 322',
  // Upper wing paths gently descending into Mid-Town Square
  'M 168 408 C 145 480, 152 545, 190 628',
  'M 672 408 C 695 480, 688 545, 650 628',
  // Royal boulevard curving down from Keep terrace stairs to Mid-Town Square loop
  'M 420 380 C 420 445, 340 475, 295 520 C 260 555, 228 590, 190 628',
  'M 420 380 C 420 445, 500 475, 545 520 C 580 555, 612 590, 650 628',
  // Mid-Town Square crescent connecting War College -> Treasury -> Masons
  'M 190 628 C 250 688, 325 702, 420 688',
  'M 650 628 C 590 688, 515 702, 420 688',
  // Winding central connector downward from Mid-Town to Faction Promenade
  'M 420 688 C 365 760, 310 800, 255 862',
  'M 420 688 C 475 760, 530 800, 585 862',
  // Mid-Town flanks flowing into Elves & Wizards outer promenade alcoves
  'M 190 668 C 130 765, 115 900, 145 1032',
  'M 650 668 C 710 765, 725 900, 695 1032',
  // Inner connections linking upper & lower Faction Hall alcoves
  'M 255 862 C 215 940, 185 980, 145 1032',
  'M 585 862 C 625 940, 655 980, 695 1032',
  'M 255 862 C 330 915, 390 960, 420 1052',
  'M 585 862 C 510 915, 450 960, 420 1052',
  // Graceful southern promenade crescent + south town gate exit
  'M 145 1032 C 225 1105, 320 1120, 420 1052',
  'M 695 1032 C 615 1105, 520 1120, 420 1052',
  'M 420 1085 L 420 1320',
];

function padSvg(p, strokeColor = '#4a3522', fillColor = '#d4c39e') {
  return `
    <ellipse cx="${p.cx}" cy="${p.cy + 4}" rx="${p.rx + 8}" ry="${p.ry + 6}" fill="#3b5e2e" opacity="0.55" />
    <ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx + 4}" ry="${p.ry + 4}" fill="${strokeColor}" />
    <ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" fill="${fillColor}" />
    <ellipse cx="${p.cx}" cy="${p.cy}" rx="${Math.round(p.rx * 0.84)}" ry="${Math.round(p.ry * 0.82)}" fill="none" stroke="#9e8a67" stroke-width="2.5" stroke-dasharray="6 5" />
  `;
}

async function main() {
  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });

  const roadCurbs = ROADS.map(
    (d) => `<path d="${d}" fill="none" stroke="#4a3522" stroke-width="46" stroke-linecap="round" stroke-linejoin="round" />`
  ).join('\n');
  const roadMid = ROADS.map(
    (d) => `<path d="${d}" fill="none" stroke="#9e8b6b" stroke-width="38" stroke-linecap="round" stroke-linejoin="round" />`
  ).join('\n');
  const roadFill = ROADS.map(
    (d) => `<path d="${d}" fill="none" stroke="#cbb892" stroke-width="30" stroke-linecap="round" stroke-linejoin="round" />`
  ).join('\n');

  const padMarkup = Object.values(PADS)
    .map((p) => padSvg(p))
    .join('\n');

  const trees = [
    [52, 130, 38], [130, 95, 42], [240, 82, 36], [350, 74, 34], [490, 74, 34], [600, 82, 36], [710, 95, 42], [790, 130, 38],
    [45, 250, 34], [795, 250, 34],
    [42, 485, 36], [798, 485, 36],
    [40, 780, 38], [800, 780, 38],
    [44, 1135, 36], [140, 1215, 40], [260, 1245, 36], [580, 1245, 36], [700, 1215, 40], [796, 1135, 36],
  ].map(([cx, cy, r]) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#2e5926" stroke="#1d3818" stroke-width="3" />
     <circle cx="${cx - r * 0.2}" cy="${cy - r * 0.2}" r="${r * 0.55}" fill="#447e34" />`
  ).join('\n');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#538540" />
    <!-- Subtle elevated hillside band behind North Crown Terrace -->
    <ellipse cx="420" cy="240" rx="460" ry="230" fill="#467336" />
    <ellipse cx="420" cy="285" rx="370" ry="155" fill="#5e9347" />
    <!-- Soft outer low stone town wall wrapping organically -->
    <path d="M 105 260 C 120 140, 720 140, 735 260 C 785 450, 795 920, 755 1120 C 705 1210, 560 1218, 470 1215 M 370 1215 C 280 1218, 135 1210, 85 1120 C 45 920, 55 450, 105 260"
      fill="none" stroke="#3a2a1e" stroke-width="26" stroke-linecap="round" />
    <path d="M 105 260 C 120 140, 720 140, 735 260 C 785 450, 795 920, 755 1120 C 705 1210, 560 1218, 470 1215 M 370 1215 C 280 1218, 135 1210, 85 1120 C 45 920, 55 450, 105 260"
      fill="none" stroke="#a69881" stroke-width="18" stroke-linecap="round" />
    <!-- Winding cobblestone roads -->
    ${roadCurbs}
    ${roadMid}
    ${roadFill}
    <!-- North Crown Terrace stone retaining ledge & steps -->
    <path d="M 285 330 Q 420 420 555 330 L 555 362 Q 420 452 285 362 Z" fill="#8f816a" stroke="#3a2a1e" stroke-width="4" />
    <rect x="392" y="365" width="56" height="40" rx="5" fill="#d8cbb0" stroke="#3a2a1e" stroke-width="3" />
    <line x1="394" y1="378" x2="446" y2="378" stroke="#6f604a" stroke-width="2" />
    <line x1="394" y1="391" x2="446" y2="391" stroke="#6f604a" stroke-width="2" />
    <!-- 11 Empty circular cobblestone building pads -->
    ${padMarkup}
    <!-- Twin low stone gate piers flanking South Town Gate entrance -->
    <rect x="348" y="1192" width="32" height="38" rx="6" fill="#c7baa0" stroke="#3a2a1e" stroke-width="4" />
    <rect x="460" y="1192" width="32" height="38" rx="6" fill="#c7baa0" stroke="#3a2a1e" stroke-width="4" />
    <!-- Outer framing foliage only (zero overlap on any pad) -->
    ${trees}
  </svg>`;

  await sharp(Buffer.from(svg)).png().toFile(OUT_PATH);
  console.log(`Rendered ${OUT_PATH} (${W}x${H})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
