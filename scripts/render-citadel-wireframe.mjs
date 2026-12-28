#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_PATH = path.resolve('raw-spritesheets/wireframes/wireframe_citadel_hub.png');
const W = 840;
const H = 1620;

// Pure geometric layout guide — ZERO text so Nano Banana never hallucinates letters onto terrain.
// Exact plot coordinates matching SPEC.md §2.6 (worldW = 840, worldH = 1620).
const PADS = {
  // Upper Terrace (all 3 visible immediately on mobile portrait launch)
  keep: { cx: 420, cy: 270, rx: 108, ry: 62 },
  warCollege: { cx: 185, cy: 465, rx: 70, ry: 44 },
  crownward: { cx: 645, cy: 475, rx: 62, ry: 38 },
  // Mid-Village
  treasury: { cx: 240, cy: 745, rx: 70, ry: 44 },
  forge: { cx: 625, cy: 730, rx: 70, ry: 44 },
  // Lower-Mid Village
  masons: { cx: 215, cy: 1005, rx: 70, ry: 44 },
  spire: { cx: 610, cy: 990, rx: 70, ry: 44 },
  // South Village & Meadows
  sylvan: { cx: 165, cy: 1245, rx: 62, ry: 38 },
  solar: { cx: 445, cy: 1210, rx: 62, ry: 38 },
  orcs: { cx: 685, cy: 1265, rx: 62, ry: 38 },
  pyre: { cx: 315, cy: 1415, rx: 62, ry: 38 },
};

// Organic, asymmetric winding cobblestone boulevard + side footpaths
const ROADS = [
  // Keep terrace front steps descending to Upper Plaza split
  'M 420 330 C 420 382, 412 412, 392 440',
  // Upper Plaza curving west to War College & east to Humans Hall
  'M 392 440 C 315 442, 245 450, 185 465',
  'M 392 440 C 480 448, 565 462, 645 475',
  // Winding western village road: War College -> Treasury -> Masons -> Elves
  'M 185 505 C 150 585, 188 665, 240 745',
  'M 240 785 C 215 865, 195 925, 215 1005',
  'M 215 1045 C 180 1120, 152 1175, 165 1245',
  // Winding eastern village road: Humans Hall -> Forge -> Spire -> Orcs
  'M 645 510 C 662 595, 650 658, 625 730',
  'M 625 770 C 642 848, 634 918, 610 990',
  'M 610 1030 C 648 1110, 682 1185, 685 1265',
  // Asymmetric central S-curve boulevard connecting upper terrace to mid & south squares
  'M 392 440 C 415 530, 445 605, 420 688',
  // Cross-village connectors through central plaza
  'M 240 745 C 312 712, 365 696, 420 688',
  'M 420 688 C 495 688, 560 706, 625 730',
  // Central lane meandering from mid plaza down around grassy green to Spartans & Lower-Mid
  'M 420 688 C 392 785, 365 860, 405 945 C 435 1010, 450 1115, 445 1210',
  'M 215 1005 C 305 970, 355 955, 405 945',
  'M 610 990 C 530 965, 472 952, 405 945',
  // Southern village paths linking Elves, Spartans, Orcs, Pyre & South Gate
  'M 165 1245 C 258 1240, 350 1228, 445 1210',
  'M 445 1210 C 538 1225, 615 1248, 685 1265',
  'M 165 1280 C 205 1352, 255 1388, 315 1415',
  'M 445 1245 C 410 1320, 365 1372, 315 1415',
  'M 685 1300 C 625 1395, 530 1445, 438 1475',
  'M 315 1448 C 365 1468, 405 1474, 438 1475',
  // South Town Gate exit road passing (430, 1565)
  'M 438 1475 C 434 1515, 430 1542, 430 1620',
];

function padSvg(p, strokeColor = '#4a3522', fillColor = '#d4c39e') {
  return `
    <ellipse cx="${p.cx}" cy="${p.cy + 4}" rx="${p.rx + 8}" ry="${p.ry + 6}" fill="#3b5e2e" opacity="0.52" />
    <ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx + 4}" ry="${p.ry + 4}" fill="${strokeColor}" />
    <ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" fill="${fillColor}" />
    <ellipse cx="${p.cx}" cy="${p.cy}" rx="${Math.round(p.rx * 0.84)}" ry="${Math.round(p.ry * 0.82)}" fill="none" stroke="#9e8a67" stroke-width="2.5" stroke-dasharray="6 5" />
  `;
}

async function main() {
  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });

  const roadCurbs = ROADS.map(
    (d) => `<path d="${d}" fill="none" stroke="#4a3522" stroke-width="44" stroke-linecap="round" stroke-linejoin="round" />`
  ).join('\n');
  const roadMid = ROADS.map(
    (d) => `<path d="${d}" fill="none" stroke="#9e8b6b" stroke-width="36" stroke-linecap="round" stroke-linejoin="round" />`
  ).join('\n');
  const roadFill = ROADS.map(
    (d) => `<path d="${d}" fill="none" stroke="#cbb892" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" />`
  ).join('\n');

  const padMarkup = Object.values(PADS)
    .map((p) => padSvg(p))
    .join('\n');

  // Sunny grassy grazing meadows in natural village pockets
  const meadows = [
    [545, 585, 88, 52],
    [95, 620, 62, 75],
    [295, 865, 68, 56],
    [525, 850, 74, 58],
    [102, 1410, 72, 68],
    [595, 1435, 92, 66],
  ].map(
    ([cx, cy, rx, ry]) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#76ad52" opacity="0.72" />`
  ).join('\n');

  // Outer perimeter trees only — strictly outside pads & main village pockets
  const trees = [
    [48, 120, 38], [135, 84, 42], [250, 72, 36], [360, 64, 34], [485, 64, 34], [595, 72, 36], [705, 84, 42], [792, 120, 38],
    [42, 240, 34], [798, 240, 34],
    [36, 425, 34], [802, 425, 34],
    [38, 720, 36], [802, 720, 36],
    [36, 1020, 34], [802, 1020, 34],
    [44, 1340, 36], [796, 1375, 36],
    [76, 1525, 40], [195, 1545, 38], [625, 1545, 38], [755, 1525, 40],
  ].map(([cx, cy, r]) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#2e5926" stroke="#1d3818" stroke-width="3" />
     <circle cx="${cx - r * 0.2}" cy="${cy - r * 0.2}" r="${r * 0.55}" fill="#447e34" />`
  ).join('\n');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#538540" />
    <!-- Subtle elevated hillside band behind North Upper Terrace -->
    <ellipse cx="420" cy="215" rx="450" ry="205" fill="#467336" />
    <ellipse cx="420" cy="255" rx="360" ry="140" fill="#5e9347" />
    <!-- Sunny grazing meadow pockets -->
    ${meadows}
    <!-- Organic asymmetric low stone town perimeter wall wrapping south to South Gate -->
    <path d="M 92 225 C 125 115, 715 115, 748 225 C 795 430, 795 1020, 768 1340 C 735 1475, 600 1518, 482 1522 M 378 1522 C 250 1518, 118 1475, 78 1340 C 48 1020, 52 430, 92 225"
      fill="none" stroke="#3a2a1e" stroke-width="24" stroke-linecap="round" />
    <path d="M 92 225 C 125 115, 715 115, 748 225 C 795 430, 795 1020, 768 1340 C 735 1475, 600 1518, 482 1522 M 378 1522 C 250 1518, 118 1475, 78 1340 C 48 1020, 52 430, 92 225"
      fill="none" stroke="#a69881" stroke-width="16" stroke-linecap="round" />
    <!-- Winding organic cobblestone roads -->
    ${roadCurbs}
    ${roadMid}
    ${roadFill}
    <!-- Upper Keep stone terrace retaining ledge & steps -->
    <path d="M 285 288 Q 420 375 555 288 L 555 320 Q 420 408 285 320 Z" fill="#8f816a" stroke="#3a2a1e" stroke-width="4" />
    <rect x="392" y="324" width="56" height="42" rx="5" fill="#d8cbb0" stroke="#3a2a1e" stroke-width="3" />
    <line x1="394" y1="337" x2="446" y2="337" stroke="#6f604a" stroke-width="2" />
    <line x1="394" y1="351" x2="446" y2="351" stroke="#6f604a" stroke-width="2" />
    <!-- 11 Empty circular cobblestone building pads -->
    ${padMarkup}
    <!-- Twin low stone gate piers flanking South Village Gate (430, 1565) -->
    <rect x="364" y="1508" width="32" height="38" rx="6" fill="#c7baa0" stroke="#3a2a1e" stroke-width="4" />
    <rect x="466" y="1508" width="32" height="38" rx="6" fill="#c7baa0" stroke="#3a2a1e" stroke-width="4" />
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
