#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { createServer } from 'vite';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SKIP_DIST = process.argv.includes('--skip-dist');

let totalAssertions = 0;
let failedAssertions = 0;
const failures = [];

function assert(condition, message) {
  totalAssertions++;
  if (!condition) {
    failedAssertions++;
    failures.push(message);
    throw new Error(message);
  }
}

function softAssert(condition, message) {
  totalAssertions++;
  if (!condition) {
    failedAssertions++;
    failures.push(message);
    console.error(`  [FAIL] ${message}`);
    return false;
  }
  return true;
}

async function runSuite(title, fn) {
  console.log(`\n=== ${title} ===`);
  const beforeFails = failedAssertions;
  try {
    await fn();
    if (failedAssertions === beforeFails) {
      console.log(`  [PASS] ${title}`);
    }
  } catch (err) {
    if (failedAssertions === beforeFails) {
      failedAssertions++;
      failures.push(`${title}: ${err?.message ?? String(err)}`);
    }
    console.error(`  [FAIL] ${title}: ${err?.message ?? String(err)}`);
  }
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function createMockContext2D() {
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  return new Proxy(
    {
      canvas: { width: 840, height: 1340 },
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      lineCap: 'butt',
      lineJoin: 'round',
      shadowColor: 'transparent',
      shadowBlur: 0,
      createLinearGradient: grad,
      createRadialGradient: grad,
      createPattern: () => ({}),
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      getImageData: (_x, _y, w, h) => ({
        data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
        width: w,
        height: h,
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
    }
  );
}

function createMockCanvas(width = 1280, height = 900) {
  const ctx = createMockContext2D();
  return {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height, right: width, bottom: height }),
    getContext: (kind) => (kind === '2d' ? ctx : null),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

function installDomStubs() {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  globalThis.window = {
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 900,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  globalThis.document = {
    createElement: (tag) => (tag === 'canvas' ? createMockCanvas(256, 256) : {}),
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  return () => {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRaf;
    if (prevCancelRaf === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = prevCancelRaf;
  };
}

function worldToClientFor1280x900(wx, wy) {
  const viewportW = 1280;
  const viewportH = 900;
  const worldW = 840;
  const topPad = Math.max(54, Math.min(68, viewportH * 0.072));
  const botPad = Math.max(202, Math.min(224, viewportH * 0.24));
  const worldSpanY = 1272 - 45;
  const viewScale = Math.min(viewportW / worldW, Math.max(120, viewportH - topPad - botPad) / worldSpanY);
  const viewOffsetX = (viewportW - worldW * viewScale) * 0.5;
  const viewOffsetY = topPad - 45 * viewScale;
  return {
    clientX: wx * viewScale + viewOffsetX,
    clientY: wy * viewScale + viewOffsetY,
  };
}

async function walkFiles(dir) {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  const vite = await createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    // -------------------------------------------------------------------------
    // 1. Knight Squad Rework, R7 Buffs & ENEMY_DEFS Unchanged
    // -------------------------------------------------------------------------
    await runSuite('1. Knight Squad Rework (R4), R7 Card Buffs & ENEMY_DEFS', async () => {
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const { CARD_DEFS, ENEMY_DEFS, getCardStatsAtLevel } = dataMod;

      // Knight squad rework
      const guard = CARD_DEFS.guard;
      softAssert(guard.spawnCount === 2, `CARD_DEFS.guard.spawnCount expected 2, got ${guard.spawnCount}`);
      softAssert(guard.baseHp < 260 && guard.baseHp >= 150, `CARD_DEFS.guard.baseHp expected 150..259, got ${guard.baseHp}`);
      softAssert(guard.baseHp * guard.spawnCount >= 300, `guard total squad HP expected >= 300, got ${guard.baseHp * guard.spawnCount}`);
      softAssert(/2/.test(guard.roleTag), `guard.roleTag expected to mention 2, got "${guard.roleTag}"`);
      softAssert(guard.manaCost === 3, `guard.manaCost expected 3, got ${guard.manaCost}`);
      softAssert(getCardStatsAtLevel('guard', 1).spawnCount === 2, 'getCardStatsAtLevel("guard", 1).spawnCount should be 2');

      const sun = CARD_DEFS.sun_knight;
      softAssert(sun.spawnCount === 3, `CARD_DEFS.sun_knight.spawnCount expected 3, got ${sun.spawnCount}`);
      softAssert(sun.baseHp < 460 && sun.baseHp >= 180, `CARD_DEFS.sun_knight.baseHp expected 180..459, got ${sun.baseHp}`);
      softAssert(sun.baseHp * sun.spawnCount >= 500, `sun_knight total squad HP expected >= 500, got ${sun.baseHp * sun.spawnCount}`);
      softAssert(/3/.test(sun.roleTag), `sun_knight.roleTag expected to mention 3, got "${sun.roleTag}"`);
      softAssert(sun.manaCost === 5, `sun_knight.manaCost expected 5, got ${sun.manaCost}`);
      softAssert(getCardStatsAtLevel('sun_knight', 1).spawnCount === 3, 'getCardStatsAtLevel("sun_knight", 1).spawnCount should be 3');

      // Check Oakheart single-sapling guardrail in expeditionEngine.ts
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
      const oakheartMatch = engineSrc.match(/oakheart[\s\S]{0,600}spawnCount\s*:\s*1/);
      softAssert(Boolean(oakheartMatch), 'Elder Oakheart passive in expeditionEngine.ts must keep spawnCount: 1 for Sapling Tank');

      // R7 Unit/Spell/Building Buffs (strictly > pre-update baselines)
      // Note: Pass 5 R2 converted the 4 2-Mana swarms to 4-unit (5 at Lv.3) glass-cannon squads (total squad HP > pre-update 3-unit baseline) and buffed guard to 235/24.
      softAssert(guard.baseHp === 235 && guard.baseDamage === 24, `guard Pass 5 R2 stats expected 235/24, got ${guard.baseHp}/${guard.baseDamage}`);
      for (const swarmId of ['squire_trio', 'goblin_swarm', 'elf_sprites', 'wiz_sparks']) {
        const sc = CARD_DEFS[swarmId];
        softAssert(
          sc.spawnCount === 4 && getCardStatsAtLevel(swarmId, 3).spawnCount === 5,
          `${swarmId} expected 4 base / 5 Lv.3 spawnCount, got ${sc.spawnCount} / ${getCardStatsAtLevel(swarmId, 3).spawnCount}`
        );
      }
      softAssert(
        CARD_DEFS.elf_dancer.lv3Trait === '+18% Atk Speed' &&
          CARD_DEFS.elf_dancer.lv5Trait === '+18% Damage' &&
          CARD_DEFS.wiz_sparks.lv5Trait === '+15% Damage' &&
          CARD_DEFS.elf_archer.lv3Trait === '+25% Damage',
        'R2 trait copy updates for elf_dancer (+18%), wiz_sparks (+15%), and elf_archer (+25% Damage) mismatch'
      );

      const preBaseline = {
        goblin_swarm: { squadHp: 82 * 3, baseDamage: 15 },
        crossbow: { baseHp: 120, baseDamage: 24 },
        orc_brute: { baseHp: 450, baseDamage: 48 },
        sapper_duo: { baseHp: 100, baseDamage: 145 },
        warlord: { baseHp: 940, baseDamage: 82 },
        squire_trio: { squadHp: 96 * 3, baseDamage: 14 },
        royal_cleric: { baseHp: 140, baseDamage: 26 },
        elf_sprites: { squadHp: 74 * 3, baseDamage: 16 },
        elf_archer: { baseHp: 110, baseDamage: 27 },
        elf_dancer: { baseHp: 155, baseDamage: 34 },
        elf_stag: { baseHp: 300, baseDamage: 38 },
        elf_treant: { baseHp: 640, baseDamage: 48 },
        spartan_hoplites: { baseHp: 215, baseDamage: 24 },
        spartan_javelin: { baseHp: 98, baseDamage: 20 },
        spartan_captain: { baseHp: 350, baseDamage: 38 },
        spartan_chariot: { baseHp: 520, baseDamage: 62 },
        spartan_ballista: { baseHp: 210, baseDamage: 56 },
        wiz_sparks: { squadHp: 76 * 3, baseDamage: 16 },
        wiz_pyro: { baseHp: 118, baseDamage: 28 },
        wiz_prism: { baseHp: 195, baseDamage: 24 },
        wiz_golem: { baseHp: 560, baseDamage: 46 },
        wiz_phoenix: { baseHp: 780, baseDamage: 74 },
        arrow_rain: { baseDamage: 72, spellRadius: 128 },
        frost_nova: { baseDamage: 62, spellRadius: 138 },
        barrel_roll: { baseDamage: 78 },
        elf_volley: { baseDamage: 66, spellRadius: 132 },
        spartan_flare: { baseDamage: 74, spellRadius: 135 },
        wiz_fireball: { baseDamage: 92, spellRadius: 130 },
        human_shrine: { baseHp: 380, baseDamage: 28 },
        orc_hut: { baseHp: 420 },
        elf_watchtower: { baseHp: 320, baseDamage: 32 },
        spartan_turret: { baseHp: 440, baseDamage: 46 },
        wiz_manawell: { baseHp: 340 },
      };

      for (const [cardId, base] of Object.entries(preBaseline)) {
        const card = CARD_DEFS[cardId];
        if (!softAssert(Boolean(card), `Missing card ${cardId}`)) continue;
        if (base.squadHp !== undefined) {
          const squadHp = card.baseHp * card.spawnCount;
          softAssert(squadHp > base.squadHp, `R7/R2 swarm squad HP: ${cardId} (${squadHp}) must exceed pre-update baseline (${base.squadHp})`);
        }
        if (base.baseHp !== undefined) {
          softAssert(card.baseHp > base.baseHp, `R7 buff: ${cardId}.baseHp (${card.baseHp}) must exceed pre-update baseline (${base.baseHp})`);
        }
        if (base.baseDamage !== undefined) {
          softAssert(card.baseDamage > base.baseDamage, `R7 buff: ${cardId}.baseDamage (${card.baseDamage}) must exceed pre-update baseline (${base.baseDamage})`);
        }
        if (base.spellRadius !== undefined) {
          softAssert((card.spellRadius ?? 0) > base.spellRadius, `R7 buff: ${cardId}.spellRadius (${card.spellRadius}) must exceed pre-update baseline (${base.spellRadius})`);
        }
      }

      // ENEMY_DEFS must remain unchanged
      const expectedEnemies = {
        goblin: { baseHp: 58, damage: 10, speed: 92 },
        orc: { baseHp: 175, damage: 20, speed: 55 },
        sapper: { baseHp: 78, damage: 95, speed: 105 },
        archer: { baseHp: 72, damage: 13, speed: 74 },
        boss: { baseHp: 960, damage: 42, speed: 44 },
      };
      for (const [enemyId, exp] of Object.entries(expectedEnemies)) {
        const e = ENEMY_DEFS[enemyId];
        softAssert(
          e && e.baseHp === exp.baseHp && e.damage === exp.damage && e.speed === exp.speed,
          `ENEMY_DEFS.${enemyId} unchanged check failed (got ${JSON.stringify(e)})`
        );
      }
    });

    // -------------------------------------------------------------------------
    // 2. Percentage Armor (R5) + Engine Headless Checks (Mana, Boss Immunity, Zone)
    // -------------------------------------------------------------------------
    await runSuite('2. Armor Percentage Retention (R5) & Headless Engine Contracts (R2/R3/R7)', async () => {
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');

      // R5: Percentage-based armor reduction retained
      softAssert(
        /dmg\s*\*=\s*1\s*-\s*Math\.min\(\s*0\.65\s*,\s*effArmor\s*\)/.test(engineSrc),
        'damageUnit must retain percentage armor reduction: dmg *= 1 - Math.min(0.65, effArmor)'
      );
      softAssert(
        /1\s*-\s*Math\.min\(\s*0\.55\s*,\s*armor\s*\+\s*ward\s*\)/.test(engineSrc),
        'damageKeep must retain percentage armor reduction: 1 - Math.min(0.55, armor + ward)'
      );
      softAssert(
        !/dmg\s*-=\s*.*armor/i.test(engineSrc),
        'No flat armor subtraction (dmg -= ...armor...) allowed in expeditionEngine.ts'
      );

      // Headless black-box simulation via ExpeditionEngine
      const restoreGlobals = installDomStubs();
      try {
        const { createDefaultSave } = await vite.ssrLoadModule('/src/game/saveSchema.ts');
        const { CARD_DEFS } = await vite.ssrLoadModule('/src/game/data.ts');
        const { ExpeditionEngine } = await vite.ssrLoadModule('/src/game/expeditionEngine.ts');

        // Wave 1 checks: Mana regen pacing & Deployment zone
        let latestHud = null;
        const save1 = createDefaultSave();
        // Ensure guard and arrow_rain are in deck
        save1.equippedDeck = ['guard', 'goblin_swarm', 'arrow_rain', 'crossbow', 'orc_brute', 'sapper_duo'];
        const engine1 = new ExpeditionEngine(
          createMockCanvas(1280, 900),
          'elven_greatwood',
          1,
          save1,
          {
            onHudUpdate: (s) => {
              latestHud = s;
            },
            onWaveCheckpoint: () => {},
            onRunComplete: () => {},
          }
        );

        try {
          softAssert(Boolean(latestHud), 'Wave 1 ExpeditionEngine emitted initial HUD snapshot');
          // Monarch gives 1.1x mana regen; 0.62 * 1.1 = 0.682 (old was 0.88 * 1.1 = 0.968)
          softAssert(
            latestHud.manaRegenRate > 0.55 && latestHud.manaRegenRate < 0.75,
            `Wave 1 manaRegenRate expected ~0.682 (0.62 base * 1.1), got ${latestHud.manaRegenRate}`
          );

          // Test deployment behind Keep (420, 1220) vs inside Keep (420, 1120) using public drag API
          const guardIdx = latestHud.hand.findIndex(
            (c) => c.affordable && CARD_DEFS[c.cardId]?.kind === 'unit'
          );
          if (softAssert(guardIdx >= 0, 'Expected unit card in starter hand')) {
            const manaBefore = latestHud.mana;
            const insideKeep = worldToClientFor1280x900(420, 1120);
            engine1.beginCardDrag(guardIdx, insideKeep.clientX, insideKeep.clientY);
            engine1.endCardDrag(insideKeep.clientX, insideKeep.clientY);
            softAssert(
              latestHud.mana === manaBefore,
              `Dropping unit inside Keep footprint (420,1120) must be rejected (mana stayed ${latestHud.mana})`
            );

            const behindKeep = worldToClientFor1280x900(420, 1220);
            engine1.beginCardDrag(guardIdx, behindKeep.clientX, behindKeep.clientY);
            engine1.endCardDrag(behindKeep.clientX, behindKeep.clientY);
            softAssert(
              latestHud.mana < manaBefore,
              `Dropping unit behind Keep (420,1220) must succeed (mana ${manaBefore} -> ${latestHud.mana})`
            );
          }

          // Spells can be cast directly over Keep footprint
          const spellIdx = latestHud.hand.findIndex((c) => c.cardId === 'arrow_rain');
          if (spellIdx >= 0 && latestHud.hand[spellIdx].affordable) {
            const manaBeforeSpell = latestHud.mana;
            const insideKeep = worldToClientFor1280x900(420, 1120);
            engine1.beginCardDrag(spellIdx, insideKeep.clientX, insideKeep.clientY);
            engine1.endCardDrag(insideKeep.clientX, insideKeep.clientY);
            softAssert(
              latestHud.mana < manaBeforeSpell,
              `Dropping spell (arrow_rain) over Keep footprint must succeed`
            );
          }
        } finally {
          engine1.destroy();
        }

        // Wave 10 Boss Wave check: gateImmune === true while boss is queued/alive
        let bossHud = null;
        const save10 = createDefaultSave();
        const engine10 = new ExpeditionEngine(
          createMockCanvas(1280, 900),
          'elven_greatwood',
          10,
          save10,
          {
            onHudUpdate: (s) => {
              bossHud = s;
            },
            onWaveCheckpoint: () => {},
            onRunComplete: () => {},
          }
        );
        try {
          if (bossHud?.phase === 'perk_draft' && bossHud.perkChoices.length > 0) {
            engine10.pickPerk(bossHud.perkChoices[0].perk.id);
          }
          softAssert(bossHud?.isBoss === true, `Wave 10 should have isBoss === true (got ${bossHud?.isBoss})`);
          softAssert(
            bossHud?.gateImmune === true,
            `Wave 10 Boss wave must expose gateImmune === true while boss is queued/alive (got ${bossHud?.gateImmune})`
          );
        } finally {
          engine10.destroy();
        }
      } finally {
        restoreGlobals();
      }
    });

    // -------------------------------------------------------------------------
    // 3. computeUnitSpawnPositions & isInsideKeepFootprint Contracts
    // -------------------------------------------------------------------------
    await runSuite('3. computeUnitSpawnPositions & isInsideKeepFootprint Contracts (R3/R6)', async () => {
      const engineMod = await vite.ssrLoadModule('/src/game/expeditionEngine.ts');
      const { isInsideKeepFootprint, computeUnitSpawnPositions } = engineMod;

      assert(
        typeof isInsideKeepFootprint === 'function',
        'expeditionEngine.ts must export isInsideKeepFootprint(x, y, pad)'
      );
      assert(
        typeof computeUnitSpawnPositions === 'function',
        'expeditionEngine.ts must export computeUnitSpawnPositions(cx, cy, spawnCount, minY, maxY)'
      );

      // Keep footprint: minX: 336, maxX: 504, minY: 1056, maxY: 1192
      softAssert(isInsideKeepFootprint(420, 1120) === true, 'Center of Keep (420,1120) must be inside footprint');
      softAssert(isInsideKeepFootprint(336, 1056) === true, 'Top-left corner (336,1056) must be inside footprint');
      softAssert(isInsideKeepFootprint(504, 1192) === true, 'Bottom-right corner (504,1192) must be inside footprint');

      softAssert(isInsideKeepFootprint(220, 1120) === false, 'Left of Keep (220,1120) must be outside footprint');
      softAssert(isInsideKeepFootprint(620, 1120) === false, 'Right of Keep (620,1120) must be outside footprint');
      softAssert(isInsideKeepFootprint(420, 1220) === false, 'Behind Keep (420,1220) must be outside footprint');
      softAssert(isInsideKeepFootprint(420, 1000) === false, 'Above Keep (420,1000) must be outside footprint');

      // Building padding (pad = 18)
      softAssert(
        isInsideKeepFootprint(324, 1120, 0) === false && isInsideKeepFootprint(324, 1120, 18) === true,
        'Building padding pad=18 must exclude (324,1120)'
      );
      softAssert(
        isInsideKeepFootprint(516, 1120, 0) === false && isInsideKeepFootprint(516, 1120, 18) === true,
        'Building padding pad=18 must exclude (516,1120)'
      );
      softAssert(
        isInsideKeepFootprint(420, 1204, 0) === false && isInsideKeepFootprint(420, 1204, 18) === true,
        'Building padding pad=18 must exclude (420,1204)'
      );
      softAssert(
        isInsideKeepFootprint(310, 1120, 18) === false,
        'Outside padded footprint (310,1120, pad=18) must be allowed'
      );

      // Multi-unit formation positions across counts 1..4 and boundary anchors
      const anchors = [
        [420, 860],
        [240, 1140],
        [600, 1140],
        [420, 1220],
        [330, 1140],
        [510, 1140],
        [420, 1198],
        [94, 1246],
        [746, 1246],
      ];
      for (const count of [1, 2, 3, 4]) {
        for (const [cx, cy] of anchors) {
          const pts = computeUnitSpawnPositions(cx, cy, count, 690, 1246);
          softAssert(
            Array.isArray(pts) && pts.length === count,
            `computeUnitSpawnPositions(${cx}, ${cy}, ${count}) expected ${count} positions, got ${pts?.length}`
          );
          for (const p of pts) {
            softAssert(
              Number.isFinite(p.x) && Number.isFinite(p.y),
              `Spawn position must be finite: ${JSON.stringify(p)}`
            );
            softAssert(
              p.x >= 94 && p.x <= 746 && p.y >= 690 && p.y <= 1246,
              `Spawn position (${p.x}, ${p.y}) out of arena bounds [94..746, 690..1246]`
            );
            softAssert(
              !isInsideKeepFootprint(p.x, p.y, 0),
              `Spawn position (${p.x}, ${p.y}) for anchor (${cx},${cy}, count=${count}) landed inside Keep footprint`
            );
          }
        }
      }

      // Open-lane multi-unit positions should be distinct
      const trio = computeUnitSpawnPositions(420, 860, 3, 690, 1246);
      const uniqueKeys = new Set(trio.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
      softAssert(uniqueKeys.size === 3, `Expected 3 distinct positions for spawnCount=3, got ${uniqueKeys.size}`);
    });

    // -------------------------------------------------------------------------
    // 4. All 40 Decrees Tokenize Cleanly via renderHighlightedDecreeDesc (R8)
    // -------------------------------------------------------------------------
    await runSuite('4. Royal Decree Keywords & Layout Contracts (R8)', async () => {
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const kwMod = await vite.ssrLoadModule('/src/ui/decreeKeywords.tsx');
      const { PERK_DEFS, getPerkDescAtLevel } = dataMod;
      const { tokenizeDecreeDesc, renderHighlightedDecreeDesc } = kwMod;

      // R1: Website <title> check
      const indexHtml = await fs.readFile(path.join(ROOT_DIR, 'index.html'), 'utf8');
      const titleMatch = indexHtml.match(/<title>([^<]*)<\/title>/i);
      const titleText = titleMatch ? titleMatch[1].trim() : '';
      softAssert(titleText.length > 0, 'index.html must contain a non-empty <title>');
      softAssert(!/[—–]/.test(titleText), `index.html <title> must not contain em/en dash (—/–), got "${titleText}"`);
      softAssert(
        !/\bTD\b/i.test(titleText) && !/tower\s*defense/i.test(titleText),
        `index.html <title> must not contain "TD" or "tower defense", got "${titleText}"`
      );

      softAssert(PERK_DEFS.length === 40, `Expected 40 decrees in PERK_DEFS, got ${PERK_DEFS.length}`);
      assert(typeof tokenizeDecreeDesc === 'function', 'decreeKeywords.tsx must export tokenizeDecreeDesc');
      assert(typeof renderHighlightedDecreeDesc === 'function', 'decreeKeywords.tsx must export renderHighlightedDecreeDesc');

      // Track 1: wiz_phoenix_rekindle wording must match 65% Attack Damage Fire Blast AoE
      const phoenixLv1 = getPerkDescAtLevel('wiz_phoenix_rekindle', 1);
      softAssert(
        phoenixLv1 === 'Wizards: +18% Attack Speed · On Death: Fire Blast (65% Attack Damage AoE)',
        `wiz_phoenix_rekindle lv1 wording mismatch: "${phoenixLv1}"`
      );
      softAssert(
        !/Ember AoE/i.test(phoenixLv1) && /65% Attack Damage/.test(phoenixLv1) && /Fire Blast/.test(phoenixLv1),
        `wiz_phoenix_rekindle must accurately describe 65% Attack Damage Fire Blast AoE, got "${phoenixLv1}"`
      );

      for (const perk of PERK_DEFS) {
        softAssert(
          !/\b(always|now)\b/i.test(perk.desc),
          `PERK_DEFS.${perk.id}.desc must not contain "always" or "now": "${perk.desc}"`
        );
        const testLevels = Array.from({ length: perk.maxLevel }, (_, i) => i + 1);
        for (const lv of testLevels) {
          const desc = getPerkDescAtLevel(perk.id, lv);
          softAssert(typeof desc === 'string' && desc.trim().length > 0, `Empty description for ${perk.id} lv${lv}`);
          softAssert(
            !/\b(always|now)\b/i.test(desc),
            `Decree ${perk.id} lv${lv} must not contain "always" or "now": "${desc}"`
          );
          softAssert(
            /^[^:()]+(?:\s*\([^()]+\))?:\s+\S+/.test(desc),
            `Decree ${perk.id} lv${lv} must match "Subject[ (Condition)]: Effect" structure, got: "${desc}"`
          );
          softAssert(
            !/\+\s+\+/.test(desc),
            `Decree ${perk.id} lv${lv} must not contain "+ +" double-plus separator: "${desc}"`
          );

          const tokens = tokenizeDecreeDesc(desc);
          const joinedTokens = tokens.map((t) => t.text).join('');
          softAssert(
            joinedTokens === desc,
            `tokenizeDecreeDesc round-trip mismatch for ${perk.id} lv${lv}: "${joinedTokens}" !== "${desc}"`
          );
          softAssert(
            tokens.some((t) => t.category !== null),
            `tokenizeDecreeDesc matched 0 keywords for ${perk.id} lv${lv}: "${desc}"`
          );

          const html = renderToStaticMarkup(React.createElement('div', null, renderHighlightedDecreeDesc(desc)));
          const inner = html.replace(/^<div>/, '').replace(/<\/div>$/, '');

          // Extract keyword spans/strongs
          const spanMatches = [...inner.matchAll(/<(?:span|strong)\b([^>]*)>([\s\S]*?)<\/(?:span|strong)>/g)];
          softAssert(
            spanMatches.length >= 1,
            `Decree ${perk.id} lv${lv} produced 0 highlighted keyword elements for: "${desc}"`
          );

          for (const m of spanMatches) {
            const attrs = m[1];
            const isStrong = m[0].startsWith('<strong');
            const hasWeight = isStrong || /font-weight:\s*(700|800|900|bold)/i.test(attrs) || /class="/i.test(attrs);
            const hasColor = /color:\s*[^;"]+/i.test(attrs) || /class="/i.test(attrs);
            softAssert(
              hasWeight && hasColor,
              `Keyword element in ${perk.id} lv${lv} missing bold/color styling: ${m[0]}`
            );
          }

          // Verify zero raw markup leakage and exact text round-trip
          const stripped = decodeHtmlEntities(inner.replace(/<[^>]+>/g, ''));
          softAssert(
            stripped === desc,
            `Round-trip text mismatch for ${perk.id} lv${lv}: expected "${desc}", got "${stripped}"`
          );
          softAssert(
            !/<\/?[a-z]+|undefined|NaN|\[object Object\]/i.test(stripped),
            `Broken/raw markup found in ${perk.id} lv${lv}: "${stripped}"`
          );
        }
      }

      // Check ExpeditionHUD.tsx & styles.css R8 layout contracts
      const hudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      softAssert(hudSrc.includes('renderHighlightedDecreeDesc'), 'ExpeditionHUD.tsx must use renderHighlightedDecreeDesc');
      softAssert(hudSrc.includes('perk-inline-tag'), 'ExpeditionHUD.tsx must render .perk-inline-tag beside title');
      softAssert(hudSrc.includes('showGainChip={false}'), 'ExpeditionHUD.tsx must pass showGainChip={false} to BoonLevelBar');
      softAssert(!hudSrc.includes('perk-impact-box'), 'ExpeditionHUD.tsx must remove redundant .perk-impact-box');
      softAssert(!hudSrc.includes('Signature Trait'), 'ExpeditionHUD.tsx must not use "Signature Trait" label');
      softAssert(!hudSrc.includes('Upgrade Trait'), 'ExpeditionHUD.tsx must not use "Upgrade Trait" label');
      softAssert(hudSrc.includes('Tap "Claim & Fight" to confirm'), 'ExpeditionHUD.tsx footer must instruct player to confirm');
      softAssert(
        !hudSrc.includes('Choose 1 Royal Decree before the next wave marches:'),
        'ExpeditionHUD.tsx must remove redundant "Choose 1 Royal Decree before the next wave marches:" subtitle'
      );
      softAssert(hudSrc.includes('Rewards:'), 'ExpeditionHUD.tsx must label wave reward resources with "Rewards:"');
      softAssert(hudSrc.includes('boon-level-arrow'), 'ExpeditionHUD.tsx must use styled .boon-level-arrow SVG instead of Unicode →');
      softAssert(!/Lv\.\$\{safeCur\}\s*→/.test(hudSrc), 'ExpeditionHUD.tsx must not render skinny Unicode → in BoonLevelBar');
    });

    // -------------------------------------------------------------------------
    // 5. Unified Nano Banana Base Unit .webp Sprites Dimensions, Alpha & Zero Magenta Pixels (R9)
    // -------------------------------------------------------------------------
    await runSuite('5. Unified Nano Banana Base Unit .webp Sprites Integrity & Chroma-Key Hygiene (R9)', async () => {
      const baseUnits = [
        'unit_guard',
        'unit_knight',
        'unit_squire',
        'unit_cleric',
        'enemy_goblin',
        'enemy_archer',
        'enemy_sapper',
        'enemy_orc',
        'enemy_boss',
      ];
      const pilots = baseUnits.flatMap((u) => [
        { file: `${u}_walk.webp`, width: 768, height: 128, frames: 6 },
        { file: `${u}_attack.webp`, width: 768, height: 192, frames: 4 },
      ]);

      for (const spec of pilots) {
        const imgPath = path.join(ROOT_DIR, 'public/sprites', spec.file);
        const exists = await fs.stat(imgPath).then((s) => s.size > 0).catch(() => false);
        if (!softAssert(exists, `Missing or empty pilot sprite: ${spec.file}`)) continue;

        const { data, info } = await sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(
          info.width === spec.width && info.height === spec.height,
          `${spec.file} expected ${spec.width}x${spec.height}, got ${info.width}x${info.height}`
        );

        const frameW = Math.floor(info.width / spec.frames);
        const frameOpaqueCounts = new Array(spec.frames).fill(0);
        let magentaCount = 0;
        let firstMagenta = null;

        for (let y = 0; y < info.height; y++) {
          for (let x = 0; x < info.width; x++) {
            const idx = (y * info.width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > 20) {
              const fIdx = Math.min(spec.frames - 1, Math.floor(x / frameW));
              frameOpaqueCounts[fIdx]++;
            }
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) {
              magentaCount++;
              if (!firstMagenta) firstMagenta = { x, y, r, g, b, a };
            }
          }
        }

        for (let f = 0; f < spec.frames; f++) {
          softAssert(
            frameOpaqueCounts[f] >= 50,
            `${spec.file} frame ${f} has too few opaque pixels (${frameOpaqueCounts[f]})`
          );
        }
        softAssert(
          magentaCount === 0,
          `${spec.file} contains ${magentaCount} magenta/dark-magenta pixels (first at ${JSON.stringify(firstMagenta)})`
        );
      }
    });

    // -------------------------------------------------------------------------
    // 6. Bundled CC0 SFX & Music Manifest, Zero .ogg & License Documentation (R10/R4/R5)
    // -------------------------------------------------------------------------
    await runSuite('6. Bundled CC0 SFX & Music Manifest, Zero .ogg & License Docs (R10/R4/R5)', async () => {
      const audioMod = await vite.ssrLoadModule('/src/game/audio.ts');
      const { soundEngine, BUNDLED_SFX_FILES, BUNDLED_MUSIC_FILES } = audioMod;

      let entries = [];
      if (BUNDLED_SFX_FILES && typeof BUNDLED_SFX_FILES === 'object') {
        entries = Object.entries(BUNDLED_SFX_FILES);
      } else if (soundEngine && typeof soundEngine.getAudioDebugCatalog === 'function') {
        const sfxCatalog = soundEngine.getAudioDebugCatalog().filter((e) => e.kind === 'sfx');
        entries = sfxCatalog.map((e) => [e.key, e.dropInPath]);
      }

      assert(entries.length > 0, 'audio.ts must expose BUNDLED_SFX_FILES or soundEngine.getAudioDebugCatalog() SFX entries');
      softAssert(entries.length === 68, `Expected exact 68 bundled SFX entries, got ${entries.length}`);

      const keys = new Set(entries.map(([k]) => k));
      softAssert(keys.has('hit') || keys.has('heavy_slam'), 'Bundled SFX should cover hit/impact SFX');
      softAssert(
        keys.has('attack_sword') || keys.has('attack_arrow') || keys.has('attack_arcane'),
        'Bundled SFX should cover attack SFX'
      );
      softAssert(
        keys.has('fireball') || keys.has('frost') || keys.has('deploy_spell') || keys.has('heal'),
        'Bundled SFX should cover spell SFX'
      );
      for (const spellKey of [
        'spell_comet_incoming',
        'spell_arrow_rain',
        'spell_volley_whoosh',
        'spell_starfall',
        'spell_solar_flare',
        'spell_barrel_roll',
      ]) {
        softAssert(keys.has(spellKey), `BUNDLED_SFX_FILES missing synced spell SFX '${spellKey}'`);
      }
      softAssert(keys.has('death_enemy') || keys.has('death_boss'), 'Bundled SFX should cover death SFX');
      for (const critterKey of ['sheep_baa', 'chicken_cluck', 'villager_poke', 'villager_poke_f']) {
        softAssert(keys.has(critterKey), `BUNDLED_SFX_FILES missing critter/villager poke SFX '${critterKey}'`);
      }

      // Music manifest: 6 modes mapping to 5 bundled .mp3 files
      const musicEntries = Object.entries(BUNDLED_MUSIC_FILES ?? {});
      softAssert(musicEntries.length === 6, `Expected 6 BUNDLED_MUSIC_FILES mode entries, got ${musicEntries.length}`);
      for (const mode of ['castle', 'crownward', 'sylvan', 'solar', 'orcs', 'pyre']) {
        softAssert(typeof BUNDLED_MUSIC_FILES?.[mode] === 'string', `BUNDLED_MUSIC_FILES missing mode '${mode}'`);
      }
      const uniqueMusicFiles = new Set(musicEntries.map(([, p]) => path.basename(String(p))));
      softAssert(
        uniqueMusicFiles.size === 5,
        `Expected 5 distinct bundled .mp3 music files, got ${uniqueMusicFiles.size}: ${JSON.stringify([...uniqueMusicFiles])}`
      );
      for (const [, relPath] of musicEntries) {
        softAssert(/\.mp3$/i.test(String(relPath)), `Bundled music file must be .mp3: ${relPath}`);
        const normRel = String(relPath).replace(/^\.?\//, '');
        const pubPath = path.join(ROOT_DIR, 'public', normRel);
        const pubStat = await fs.stat(pubPath).catch(() => null);
        softAssert(Boolean(pubStat && pubStat.size > 10000), `Missing or tiny public music file: public/${normRel}`);
        if (!SKIP_DIST) {
          const distPath = path.join(ROOT_DIR, 'dist', normRel);
          const distStat = await fs.stat(distPath).catch(() => null);
          softAssert(Boolean(distStat && distStat.size > 10000), `Missing or tiny dist music file: dist/${normRel}`);
        }
      }

      // Zero .ogg files in public/audio/
      const pubAudioFiles = await fs.readdir(path.join(ROOT_DIR, 'public/audio'));
      const oggFiles = pubAudioFiles.filter((f) => /\.ogg$/i.test(f));
      softAssert(oggFiles.length === 0, `public/audio/ must contain 0 .ogg files, found: ${oggFiles.join(', ')}`);

      for (const [key, relPath] of entries) {
        softAssert(typeof relPath === 'string', `SFX path for ${key} must be a string`);
        softAssert(
          /\.wav$/i.test(relPath) && !/\.ogg$/i.test(relPath),
          `SFX ${key} (${relPath}) must be .wav (never .ogg for iOS WKWebView compatibility)`
        );
        const normRel = relPath.replace(/^\.?\//, '');
        const pubPath = path.join(ROOT_DIR, 'public', normRel);
        const pubStat = await fs.stat(pubPath).catch(() => null);
        softAssert(Boolean(pubStat && pubStat.size > 100), `Missing or empty public audio file: public/${normRel}`);

        if (!SKIP_DIST) {
          const distPath = path.join(ROOT_DIR, 'dist', normRel);
          const distStat = await fs.stat(distPath).catch(() => null);
          softAssert(Boolean(distStat && distStat.size > 100), `Missing or empty dist audio file: dist/${normRel}`);
        }
      }

      const licensePath = path.join(ROOT_DIR, 'docs/AUDIO_LICENSES.md');
      const licenseText = await fs.readFile(licensePath, 'utf8').catch(() => '');
      softAssert(licenseText.length > 50, 'docs/AUDIO_LICENSES.md must exist and be non-empty');
      softAssert(/CC0\s*1\.0/i.test(licenseText), 'docs/AUDIO_LICENSES.md must explicitly document CC0 1.0 licensing');
      for (const [key, relPath] of [...entries, ...musicEntries]) {
        const baseName = path.basename(relPath);
        softAssert(
          licenseText.includes(baseName),
          `docs/AUDIO_LICENSES.md missing provenance row for ${key} (${baseName})`
        );
      }
    });

    // -------------------------------------------------------------------------
    // 7. Production dist/ Build & AssetStudio Tree-Shaking
    // -------------------------------------------------------------------------
    await runSuite('7. Production dist/ & AssetStudio Exclusion Check', async () => {
      if (SKIP_DIST) {
        console.log('  [SKIP] --skip-dist flag passed; skipping dist/ checks.');
        return;
      }

      const distDir = path.join(ROOT_DIR, 'dist');
      const distAssetsDir = path.join(distDir, 'assets');
      const assetsEntries = await fs.readdir(distAssetsDir).catch(() => null);
      assert(Array.isArray(assetsEntries) && assetsEntries.length > 0, 'dist/assets/ must exist (run npm run build first)');

      const studioAssetNames = assetsEntries.filter((f) => /assetstudio/i.test(f));
      softAssert(
        studioAssetNames.length === 0,
        `AssetStudio chunk must not exist in dist/assets/: found ${studioAssetNames.join(', ')}`
      );

      for (const file of assetsEntries) {
        if (!file.endsWith('.js')) continue;
        const js = await fs.readFile(path.join(distAssetsDir, file), 'utf8');
        softAssert(
          !js.includes('AssetStudio') && !js.includes('Sprite & Animation Studio'),
          `Production bundle dist/assets/${file} must not contain AssetStudio code`
        );
      }

      const distFiles = await walkFiles(distDir);
      let totalBytes = 0;
      for (const f of distFiles) {
        totalBytes += (await fs.stat(f)).size;
      }
      softAssert(distFiles.length < 8000, `dist/ file count (${distFiles.length}) must be < 8000`);
      softAssert(totalBytes < 250 * 1024 * 1024, `dist/ size (${(totalBytes / 1048576).toFixed(2)} MiB) must be < 250 MiB`);
    });

    // -------------------------------------------------------------------------
    // 8. UI/UX Polish & Clarity Acceptance Contracts (R1–R5)
    // -------------------------------------------------------------------------
    await runSuite('8. UI/UX Polish & Clarity Acceptance Contracts (R1–R5)', async () => {
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const castleSceneSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');

      // Helper to extract CSS rule block by exact selector header
      const getCssBlock = (selector) => {
        const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'm');
        const m = cssSrc.match(re);
        return m ? m[1] : '';
      };

      // R1: Touch targets, .btn-close transparent red tint, and Castle canvas hitboxes
      const btnCloseCss = getCssBlock('.btn.btn-icon.btn-close');
      softAssert(Boolean(btnCloseCss), 'src/styles.css must define .btn.btn-icon.btn-close');
      softAssert(/min-width:\s*44px\s*;/.test(btnCloseCss), '.btn-close must define min-width: 44px');
      softAssert(/min-height:\s*44px\s*;/.test(btnCloseCss), '.btn-close must define min-height: 44px');
      softAssert(
        /background:\s*rgba\(\s*232\s*,\s*83\s*,\s*72\s*,\s*0?\.\d+\s*\)/.test(btnCloseCss),
        '.btn-close must define a transparent red tint background'
      );

      // Every close button ("✕" or aria-label="Close...") in CastleHUD.tsx and ExpeditionHUD.tsx must use btn-close without shrinking inline padding
      for (const [label, src] of [
        ['CastleHUD.tsx', castleHudSrc],
        ['ExpeditionHUD.tsx', expHudSrc],
      ]) {
        const closeButtons = [...src.matchAll(/<button\b[\s\S]*?<\/button>/g)].filter(
          (m) =>
            (m[0].includes('✕') || /aria-label="Close\b/i.test(m[0])) &&
            !m[0].includes('castle-hint-dismiss')
        );
        softAssert(closeButtons.length >= 1, `${label} expected at least 1 close button`);
        for (const cb of closeButtons) {
          softAssert(
            /className="[^"]*\bbtn-close\b[^"]*"/.test(cb[0]),
            `${label} close button missing .btn-close class: ${cb[0].replace(/\s+/g, ' ').slice(0, 140)}`
          );
          softAssert(
            !/style=\{\{[^}]*padding\s*:/i.test(cb[0]),
            `${label} close button must not have shrinking inline padding override: ${cb[0].replace(/\s+/g, ' ').slice(0, 140)}`
          );
        }
      }
      softAssert(
        castleHudSrc.includes('castle-hint-dismiss') && castleHudSrc.includes('onDismissCastleHint'),
        'CastleHUD.tsx must render dismissible bottom hint (.castle-hint-dismiss)'
      );

      const dockBtnCss = getCssBlock('.castle-actions-dock .btn');
      const dockMinH = dockBtnCss.match(/min-height:\s*(\d+)px/);
      softAssert(Boolean(dockMinH && Number(dockMinH[1]) >= 44), '.castle-actions-dock .btn must have min-height >= 44px');

      const drawerGreenCss = getCssBlock('.building-drawer .btn-green');
      const drawerGreenMinH = drawerGreenCss.match(/min-height:\s*(\d+)px/);
      softAssert(Boolean(drawerGreenMinH && Number(drawerGreenMinH[1]) >= 44), '.building-drawer .btn-green must have min-height >= 44px');

      const tiersToggleCss = getCssBlock('.building-tiers-toggle');
      const tiersMinH = tiersToggleCss.match(/min-height:\s*(\d+)px/);
      softAssert(Boolean(tiersMinH && Number(tiersMinH[1]) >= 44), '.building-tiers-toggle must have min-height >= 44px');

      softAssert(/getEffectiveCssZoom\s*\(/.test(castleSceneSrc), 'castleScene.ts must implement getEffectiveCssZoom()');
      softAssert(/ctx\.arc\(\s*bx\s*,\s*by\s*,\s*18\s*,/.test(castleSceneSrc), 'castleScene.ts must enlarge upgrade badge circle radius to 18');
      softAssert(/24\s*\/\s*cssZoom/.test(castleSceneSrc), 'castleScene.ts must enforce >= 44 CSS px hitbox floor (24 / cssZoom)');

      // R2: Unified Commanders Modal & Arcane Blessings (armoryInfo & heroesSubView retired in Pass 8)
      const armorySectionMatch = castleHudSrc.match(/modal === 'armory'[\s\S]*?(?=\{\/\* Cards & Deckbuilder Modal)/);
      const armorySection = armorySectionMatch ? armorySectionMatch[0] : '';
      softAssert(Boolean(armorySection), 'Could not locate Unified Commanders modal block in CastleHUD.tsx');
      softAssert(
        !castleHudSrc.includes('armoryInfo') &&
          !castleHudSrc.includes('heroesSubView') &&
          !armorySection.includes('armory-info-backdrop') &&
          !armorySection.includes('armory-info-popup'),
        'CastleHUD.tsx must retire legacy armoryInfo popup and heroesSubView Armory split'
      );
      softAssert(
        armorySection.includes('CommanderSpotlightPreview') &&
          armorySection.includes('hero-weapon-selector') &&
          armorySection.includes('hero-keep-attack-summary') &&
          armorySection.includes('commanders-blessings-section') &&
          castleHudSrc.includes('spire-blessings-cta'),
        'CastleHUD.tsx Commanders modal must include CommanderSpotlightPreview, inline hero-weapon-selector, keep-attack summary, and Arcane Blessings'
      );

      // R3: World Selection Cleanup & Differentiation
      softAssert(castleHudSrc.includes('world-biome-thumb'), 'CastleHUD.tsx must render .world-biome-thumb');
      softAssert(castleHudSrc.includes('WORLD_BIOME_THEME'), 'CastleHUD.tsx must define/use WORLD_BIOME_THEME accents');
      softAssert(
        /Best Wave:\s*\{bestWave\}\s*\/\s*100/.test(castleHudSrc),
        'CastleHUD.tsx must format world row progress as "Best Wave: {bestWave} / 100"'
      );
      softAssert(
        /<span className="world-play-chip">Play<\/span>/.test(castleHudSrc),
        'CastleHUD.tsx must label the World Selection CTA as "Play" without right arrow'
      );
      softAssert(!/WORLD\s+\{worldNum\}/.test(castleHudSrc), 'CastleHUD.tsx must omit redundant "WORLD X" prefix');
      softAssert(!/Unlocks\s+\{factionToUnlock/.test(castleHudSrc), 'CastleHUD.tsx must omit redundant "Unlocks ..." badge');
      softAssert(!/Select\s*→/.test(castleHudSrc), 'CastleHUD.tsx must not render "Select →"');
      softAssert(
        castleHudSrc.includes('Reach Wave 20 on world below'),
        'CastleHUD.tsx must render "Reach Wave 20 on world below" under locked worlds'
      );
      softAssert(
        !castleHudSrc.includes('Beat Wave 20 ★ to unlock the next World'),
        'CastleHUD.tsx must omit the removed top Worlds subtitle'
      );
      softAssert(
        !castleHudSrc.includes('Resume W{resumable.waveNumber}'),
        'CastleHUD.tsx must not render the old "Resume W{n}" badge or button label'
      );

      // R4: World Wave Selection Redesign
      softAssert(castleHudSrc.includes('world-wave-modal'), 'CastleHUD.tsx must apply .world-wave-modal backdrop class');
      softAssert(castleHudSrc.includes('Select Starting Wave'), 'CastleHUD.tsx must render "Select Starting Wave" above the wave grid');
      softAssert(
        castleHudSrc.includes('Best Wave: {selectedBestWave} / 100') && !castleHudSrc.includes('★ W20'),
        'CastleHUD.tsx must show "Best Wave: {selectedBestWave} / 100" without inline "★ W20"'
      );
      softAssert(castleHudSrc.includes('Star Milestones'), 'CastleHUD.tsx must include the Star Milestones info popup');
      const checkpointGridMatch = castleHudSrc.match(/className="checkpoint-grid"[\s\S]*?<\/div>/);
      const checkpointGridSrc = checkpointGridMatch ? checkpointGridMatch[0] : '';
      softAssert(
        Boolean(checkpointGridSrc) && !checkpointGridSrc.includes('`W${w}`') && !checkpointGridSrc.includes('<span>W{w}</span>'),
        '.checkpoint-grid must not prefix checkpoint labels with "W"'
      );
      softAssert(
        /\.modal-card\.world-wave-modal[\s\S]*?var\(--world-bg\)/.test(cssSrc),
        'src/styles.css must style .modal-card.world-wave-modal with var(--world-bg)'
      );
      softAssert(
        /const WAVE_START_OPTIONS\s*=\s*\[\s*1\s*,\s*10\s*,\s*20\s*,\s*30\s*,\s*40\s*,\s*50\s*,\s*60\s*,\s*70\s*,\s*80\s*,\s*90\s*\]/.test(castleHudSrc),
        'CastleHUD.tsx must define WAVE_START_OPTIONS = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90]'
      );

      const checkpointGridCss = getCssBlock('.checkpoint-grid');
      softAssert(
        /grid-template-columns:\s*repeat\(\s*2\s*,/.test(checkpointGridCss),
        '.checkpoint-grid must use a 2-column grid layout'
      );
      const checkpointCellCss = getCssBlock('.checkpoint-cell');
      const cpCellMinH = checkpointCellCss.match(/min-height:\s*(\d+)px/);
      softAssert(Boolean(cpCellMinH && Number(cpCellMinH[1]) >= 48), '.checkpoint-cell must have min-height >= 48px');
      softAssert(
        !/\.checkpoint-cell\s*\{[^}]*(?:min-height:\s*30px|padding:\s*5px\s+4px)/.test(cssSrc),
        'src/styles.css must not contain legacy shrinking .checkpoint-cell overrides'
      );

      const waveActionsMatch = castleHudSrc.match(/className="wave-picker-actions"[\s\S]*?<\/div>/);
      const waveActionsSrc = waveActionsMatch ? waveActionsMatch[0] : '';
      softAssert(Boolean(waveActionsSrc), 'CastleHUD.tsx must render .wave-picker-actions');
      softAssert(
        waveActionsSrc.includes('All Worlds') && !waveActionsSrc.includes('←'),
        '.wave-picker-actions must contain "All Worlds" without "←"'
      );
      softAssert(
        waveActionsSrc.includes('Start (Wave: ${chosenWave})'),
        '.wave-picker-actions must contain "Start (Wave: ${chosenWave})"'
      );
      softAssert(
        waveActionsSrc.includes('Resume (Wave: ${resumable.waveNumber})'),
        '.wave-picker-actions must contain "Resume (Wave: ${resumable.waveNumber})"'
      );

      // R5: In-Battle Enemy Spawn Counter
      softAssert(
        /enemiesToSpawn:\s*number\s*;/.test(engineSrc),
        'ExpeditionHudSnapshot in expeditionEngine.ts must declare enemiesToSpawn: number'
      );
      softAssert(
        /public getEnemiesToSpawn\(\):\s*number/.test(engineSrc),
        'ExpeditionEngine must expose public getEnemiesToSpawn(): number'
      );
      softAssert(
        /enemiesToSpawn:\s*this\.getEnemiesToSpawn\(\)/.test(engineSrc),
        'pushHudSnapshot() must emit enemiesToSpawn: this.getEnemiesToSpawn()'
      );
      softAssert(
        /className="hud-pill wave-progress-pill"\s+data-enemies-to-spawn=\{hud\.enemiesToSpawn\}/.test(expHudSrc),
        'ExpeditionHUD.tsx must wire data-enemies-to-spawn={hud.enemiesToSpawn} on .wave-progress-pill'
      );
      softAssert(
        expHudSrc.includes('{hud.enemiesRemaining} left'),
        'ExpeditionHUD.tsx .wave-progress-pill must render "{hud.enemiesRemaining} left"'
      );
      softAssert(
        !expHudSrc.includes('mini-hp-pill'),
        'ExpeditionHUD.tsx must remove duplicate Keep/Gate .mini-hp-pill pills from top bar'
      );
      softAssert(
        expHudSrc.includes('{fd.traitName} ({syn.tier})') && !expHudSrc.includes("fd.traitName.split(' ')[0]"),
        'ExpeditionHUD.tsx must display full {fd.traitName} ({syn.tier}) without .split(" ")[0] truncation'
      );
      softAssert(
        expHudSrc.includes('synergy-tooltip-popover'),
        'ExpeditionHUD.tsx must render .synergy-tooltip-popover for active synergy tier bonuses'
      );

      // R3/R4 (Plan): Unified Commanders spotlight, inline 3-button Royal Weapon selector, Keep auto-attack & Option 4A swap transition
      softAssert(
        castleHudSrc.includes('hero-weapon-selector') &&
          castleHudSrc.includes('hero-weapon-btn') &&
          castleHudSrc.includes('hero-keep-attack-summary') &&
          castleHudSrc.includes('blessings-section-panel') &&
          !castleHudSrc.includes('armory-stat-chips') &&
          !castleHudSrc.includes('armory-stat-grid') &&
          !castleHudSrc.includes('Keep +{kit.hpBonus} HP') &&
          !castleHudSrc.includes('Range {kit.attackRange}'),
        'CastleHUD.tsx must replace legacy Armory stat chips/4-tile popup with inline Royal Weapon selector & Keep Auto-Attack summary'
      );
      softAssert(
        !castleHudSrc.includes('attackFlourishRef') &&
          castleHudSrc.includes('drawReadyCommanderSprite') &&
          castleHudSrc.includes('dropOffsetY') &&
          castleHudSrc.includes('squashX') &&
          castleHudSrc.includes('squashY'),
        'CastleHUD.tsx CommanderSpotlightPreview must use drawReadyCommanderSprite + Option 4A dropOffsetY/squashX/squashY without attackFlourishRef'
      );
    });

    // -------------------------------------------------------------------------
    // 9. Faction-Aligned Worlds, Legacy Save Migration & Battle Keeps (R2/R3)
    // -------------------------------------------------------------------------
    await runSuite('9. Faction-Aligned Worlds (R2) & Battle Keep Sprites/Anchors (R3)', async () => {
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');
      const engineMod = await vite.ssrLoadModule('/src/game/expeditionEngine.ts');

      const {
        EXPEDITIONS,
        WORLD_ORDER,
        FACTION_DEFS,
        COMMANDER_DEFS,
        CARD_DEFS,
        BATTLE_KEEP_PLATFORM_ANCHORS,
        getBattleKeepSpriteKey,
      } = dataMod;
      const { parseAndMigrateSave } = saveMod;
      const { SPRITE_KEYS } = spritesMod;
      const { getCommanderAnchorPos } = engineMod;

      // R2: World IDs, names, icons, and enemyFactionId
      softAssert(
        JSON.stringify(WORLD_ORDER) ===
          JSON.stringify(['elven_greatwood', 'spartan_sun_gorge', 'orc_war_marsh', 'wizard_ember_spire']),
        `WORLD_ORDER mismatch: ${JSON.stringify(WORLD_ORDER)}`
      );

      const expectedWorlds = {
        elven_greatwood: { name: 'Elven Greatwood', spriteKey: 'icon_leaf', enemyFactionId: 'sylvan', bgSpriteKey: 'bg_elven_greatwood' },
        spartan_sun_gorge: { name: 'Spartan Sun-Gorge', spriteKey: 'icon_sun', enemyFactionId: 'solar', bgSpriteKey: 'bg_spartan_sun_gorge' },
        orc_war_marsh: { name: 'Orc War-Marsh', spriteKey: 'icon_axe', enemyFactionId: 'orcs', bgSpriteKey: 'bg_orc_war_marsh' },
        wizard_ember_spire: { name: 'Wizard Ember-Spire', spriteKey: 'icon_flame', enemyFactionId: 'pyre', bgSpriteKey: 'bg_wizard_ember_spire' },
      };

      for (const [expId, expSpec] of Object.entries(expectedWorlds)) {
        const exp = EXPEDITIONS[expId];
        if (!softAssert(Boolean(exp), `Missing EXPEDITIONS.${expId}`)) continue;
        softAssert(exp.name === expSpec.name, `EXPEDITIONS.${expId}.name expected "${expSpec.name}", got "${exp.name}"`);
        softAssert(exp.spriteKey === expSpec.spriteKey, `EXPEDITIONS.${expId}.spriteKey expected "${expSpec.spriteKey}", got "${exp.spriteKey}"`);
        softAssert(exp.enemyFactionId === expSpec.enemyFactionId, `EXPEDITIONS.${expId}.enemyFactionId expected "${expSpec.enemyFactionId}", got "${exp.enemyFactionId}"`);
        softAssert(exp.layout?.bgSpriteKey === expSpec.bgSpriteKey, `EXPEDITIONS.${expId}.layout.bgSpriteKey expected "${expSpec.bgSpriteKey}", got "${exp.layout?.bgSpriteKey}"`);
      }

      const dataSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/data.ts'), 'utf8');
      softAssert(!/\bTOWER_DEFS\b/.test(dataSrc), 'src/game/data.ts must not contain pruned TOWER_DEFS');
      softAssert(!/\bTowerType\b/.test(dataSrc), 'src/game/data.ts must not contain pruned TowerType');
      softAssert(!/\bgetTowerSpriteKey\b/.test(dataSrc), 'src/game/data.ts must not contain pruned getTowerSpriteKey');
      softAssert(!/\bWALL_TIERS\b/.test(dataSrc), 'src/game/data.ts must not contain pruned WALL_TIERS');
      softAssert(
        CARD_DEFS.wiz_manawell.buildingFallbackSpriteKey === 'castle_spire_lv3',
        `CARD_DEFS.wiz_manawell.buildingFallbackSpriteKey expected 'castle_spire_lv3', got '${CARD_DEFS.wiz_manawell.buildingFallbackSpriteKey}'`
      );

      const bannedWorldRegex = /Timber\s+Camp|Granite\s+Quarry|Sunken\s+Mint|Crystal\s+Spire|Royal\s+Sawmill|Granite\s+Hoist|Gilded\s+Mint\s+Vault|Crystal\s+Sanctuary/i;

      for (const [expId, exp] of Object.entries(EXPEDITIONS)) {
        for (const field of ['name', 'subtitle', 'objectiveName']) {
          softAssert(
            !bannedWorldRegex.test(String(exp[field] ?? '')),
            `EXPEDITIONS.${expId}.${field} contains legacy world/objective name: "${exp[field]}"`
          );
        }
      }
      for (const [fid, fac] of Object.entries(FACTION_DEFS)) {
        for (const field of ['name', 'traitName', 'tier2Desc', 'tier4Desc', 'tier6Desc', 'unlockHint']) {
          softAssert(
            !bannedWorldRegex.test(String(fac[field] ?? '')),
            `FACTION_DEFS.${fid}.${field} contains legacy world name: "${fac[field]}"`
          );
        }
      }
      for (const [cid, cmd] of Object.entries(COMMANDER_DEFS)) {
        for (const field of ['name', 'subfactionName', 'passiveName', 'passiveDesc', 'activeName', 'activeDesc', 'unlockHint']) {
          softAssert(
            !bannedWorldRegex.test(String(cmd[field] ?? '')),
            `COMMANDER_DEFS.${cid}.${field} contains legacy world name: "${cmd[field]}"`
          );
        }
      }

      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      softAssert(
        !bannedWorldRegex.test(castleHudSrc),
        'CastleHUD.tsx must contain zero user-facing legacy world/objective names'
      );
      softAssert(
        !/\b(?:timber_camp|granite_quarry|sunken_mint|crystal_spire)\b/.test(castleHudSrc),
        'CastleHUD.tsx must not reference legacy world IDs'
      );

      // Legacy save migration maps old world IDs & old blessing IDs cleanly to new IDs
      const legacySaveJson = JSON.stringify({
        version: 1,
        equippedBlessings: ['starting_gold', 'swift_boots', 'bastion_ward', 'gem_magnet', 'royal_purse', 'bogus_blessing'],
        expeditionStars: { timber_camp: 2, granite_quarry: 1, sunken_mint: 1, crystal_spire: 0 },
        expeditionBestWave: { timber_camp: 55, granite_quarry: 24, sunken_mint: 20, crystal_spire: 12 },
        activeRun: {
          expeditionId: 'granite_quarry',
          waveNumber: 18,
          startWave: 10,
          keepHp: 500,
          keepMaxHp: 680,
          ownedPerks: { mana_spring: 2 },
          harvested: { coins: 10, wood: 5, stone: 4, gems: 1 },
          runScore: 420,
          enemiesKilled: 35,
        },
      });
      const migrated = parseAndMigrateSave(legacySaveJson);
      softAssert(migrated.expeditionBestWave.elven_greatwood === 55 && migrated.expeditionStars.elven_greatwood === 2, 'parseAndMigrateSave must migrate timber_camp -> elven_greatwood');
      softAssert(migrated.expeditionBestWave.spartan_sun_gorge === 24 && migrated.expeditionStars.spartan_sun_gorge === 1, 'parseAndMigrateSave must migrate granite_quarry -> spartan_sun_gorge');
      softAssert(migrated.expeditionBestWave.orc_war_marsh === 20 && migrated.expeditionStars.orc_war_marsh === 1, 'parseAndMigrateSave must migrate sunken_mint -> orc_war_marsh');
      softAssert(migrated.expeditionBestWave.wizard_ember_spire === 12 && migrated.expeditionStars.wizard_ember_spire === 0, 'parseAndMigrateSave must migrate crystal_spire -> wizard_ember_spire');
      softAssert(migrated.activeRun?.expeditionId === 'spartan_sun_gorge' && migrated.activeRun?.waveNumber === 18, 'parseAndMigrateSave/parseSavedRunCheckpoint must migrate activeRun.expeditionId granite_quarry -> spartan_sun_gorge');
      softAssert(
        JSON.stringify(migrated.equippedBlessings) === JSON.stringify(['royal_purse', 'windstride_crest', 'masonry_ward']),
        `parseAndMigrateSave must migrate, deduplicate, filter, and cap blessings at 3, got ${JSON.stringify(migrated.equippedBlessings)}`
      );

      const migratedTithe = parseAndMigrateSave(JSON.stringify({ equippedBlessings: ['gem_magnet'] }));
      softAssert(
        JSON.stringify(migratedTithe.equippedBlessings) === JSON.stringify(['crown_tithe']),
        `parseAndMigrateSave must migrate gem_magnet -> crown_tithe, got ${JSON.stringify(migratedTithe.equippedBlessings)}`
      );

      // Sprite count, world banner thumbs, deleted TD sprites absence, retained turret/bldg sprites, enemy towers, critters, and Battle Keep checks
      softAssert(SPRITE_KEYS.length === 257, `Expected exact SPRITE_KEYS.length === 257, got ${SPRITE_KEYS.length}`);
      const { WORLD_THUMB_KEYS, getPrimaryBattlefrontId } = spritesMod;
      softAssert(
        typeof getPrimaryBattlefrontId === 'function' && Boolean(WORLD_THUMB_KEYS),
        'sprites.ts must export WORLD_THUMB_KEYS and getPrimaryBattlefrontId'
      );
      for (const expId of WORLD_ORDER) {
        const thumbKey = WORLD_THUMB_KEYS?.[expId];
        softAssert(
          thumbKey === `thumb_${expId}` && SPRITE_KEYS.includes(thumbKey),
          `WORLD_THUMB_KEYS.${expId} must be thumb_${expId} and in SPRITE_KEYS`
        );
        const thumbPath = path.join(ROOT_DIR, 'public/sprites', `${thumbKey}.webp`);
        const thumbExists = await fs.stat(thumbPath).then((s) => s.size > 0).catch(() => false);
        if (softAssert(thumbExists, `Missing or empty world banner thumbnail ${thumbKey}.webp`)) {
          const { data: tData, info: tInfo } = await sharp(thumbPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          softAssert(
            tInfo.width === 360 && tInfo.height === 120,
            `${thumbKey}.webp expected 360x120, got ${tInfo.width}x${tInfo.height}`
          );
          let tMagenta = 0;
          for (let i = 0; i < tInfo.width * tInfo.height; i++) {
            const p = i * 4;
            if (tData[p + 3] > 10 && tData[p] > 100 && tData[p + 2] > 100 && tData[p + 1] < Math.min(tData[p], tData[p + 2]) - 35) {
              tMagenta++;
            }
          }
          softAssert(tMagenta === 0, `${thumbKey}.webp contains ${tMagenta} magenta pixels`);
        }
      }
      for (const fixKey of ['prop_barricade_sylvan', 'prop_barricade_solar', 'prop_marsh_mire', 'prop_leyline_rune']) {
        softAssert(SPRITE_KEYS.includes(fixKey), `SPRITE_KEYS missing map fixture sprite ${fixKey}`);
      }
      for (const critterKey of ['npc_sheep_walk', 'npc_chicken_walk']) {
        softAssert(SPRITE_KEYS.includes(critterKey), `SPRITE_KEYS missing ${critterKey}`);
        const cPath = path.join(ROOT_DIR, 'public/sprites', `${critterKey}.webp`);
        const cExists = await fs.stat(cPath).then((s) => s.size > 0).catch(() => false);
        if (!softAssert(cExists, `Missing or empty critter sprite ${critterKey}.webp`)) continue;
        const { data: cData, info: cInfo } = await sharp(cPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(
          cInfo.width === 768 && cInfo.height === 128,
          `${critterKey}.webp expected 768x128, got ${cInfo.width}x${cInfo.height}`
        );
        const frameW = Math.floor(cInfo.width / 6);
        const frameCounts = new Array(6).fill(0);
        let cMagenta = 0;
        for (let y = 0; y < cInfo.height; y++) {
          for (let x = 0; x < cInfo.width; x++) {
            const p = (y * cInfo.width + x) * 4;
            const r = cData[p];
            const g = cData[p + 1];
            const b = cData[p + 2];
            const a = cData[p + 3];
            if (a > 20) frameCounts[Math.min(5, Math.floor(x / frameW))]++;
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) cMagenta++;
          }
        }
        for (let f = 0; f < 6; f++) {
          softAssert(frameCounts[f] >= 30, `${critterKey}.webp frame ${f} has too few opaque pixels (${frameCounts[f]})`);
        }
        softAssert(cMagenta === 0, `${critterKey}.webp contains ${cMagenta} magenta pixels`);
      }

      const enemyTowerKeys = [
        'enemy_tower_sylvan',
        'enemy_tower_solar',
        'enemy_tower_orcs',
        'enemy_tower_pyre',
      ];
      for (const etKey of enemyTowerKeys) {
        softAssert(SPRITE_KEYS.includes(etKey), `SPRITE_KEYS missing ${etKey}`);
        const etPath = path.join(ROOT_DIR, 'public/sprites', `${etKey}.webp`);
        const etExists = await fs.stat(etPath).then((s) => s.size > 0).catch(() => false);
        if (!softAssert(etExists, `Missing or empty enemy tower sprite ${etKey}.webp`)) continue;
        const { data: etData, info: etInfo } = await sharp(etPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(
          etInfo.width === 256 && etInfo.height === 256,
          `${etKey}.webp expected 256x256, got ${etInfo.width}x${etInfo.height}`
        );
        let etMagenta = 0;
        let etOpaque = 0;
        let etTransparent = 0;
        for (let i = 0; i < etInfo.width * etInfo.height; i++) {
          const p = i * 4;
          const r = etData[p];
          const g = etData[p + 1];
          const b = etData[p + 2];
          const a = etData[p + 3];
          if (a > 20) etOpaque++;
          if (a < 10) etTransparent++;
          if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) etMagenta++;
        }
        softAssert(etOpaque >= 500 && etTransparent >= 500, `${etKey}.webp invalid alpha distribution (opaque=${etOpaque}, transparent=${etTransparent})`);
        softAssert(etMagenta === 0, `${etKey}.webp has ${etMagenta} magenta pixels`);
      }

      const deletedTdSprites = [
        'tower_archer_lv1',
        'tower_bombard_lv1',
        'tower_bombard_lv2',
        'tower_barracks_lv1',
        'tower_barracks_lv2',
        'tower_frost_lv1',
        'tower_frost_lv2',
        'tower_frost_lv3',
        'wall_gate',
        'obj_timber_camp',
        'obj_quarry',
        'obj_mint',
        'obj_crystal_spire',
        'bg_timber_camp',
        'bg_granite_quarry',
        'bg_sunken_mint',
        'bg_crystal_spire',
      ];
      for (const deadKey of deletedTdSprites) {
        softAssert(!SPRITE_KEYS.includes(deadKey), `SPRITE_KEYS must not contain deleted legacy sprite ${deadKey}`);
        const deadExists = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${deadKey}.webp`)).then(() => true).catch(() => false);
        softAssert(!deadExists, `public/sprites/${deadKey}.webp must be deleted`);
      }

      const retainedSprites = [
        'tower_archer_lv2',
        'tower_archer_lv3',
        'tower_bombard_lv3',
        'tower_barracks_lv3',
        'bg_elven_greatwood',
        'bg_spartan_sun_gorge',
        'bg_orc_war_marsh',
        'bg_wizard_ember_spire',
      ];
      for (const keepKey of retainedSprites) {
        softAssert(SPRITE_KEYS.includes(keepKey), `SPRITE_KEYS must retain ${keepKey}`);
        const keepStat = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${keepKey}.webp`)).catch(() => null);
        softAssert(Boolean(keepStat && keepStat.size > 0), `public/sprites/${keepKey}.webp must exist`);
      }
      for (const lv of [1, 2, 3, 4, 5]) {
        const battleKey = `battle_keep_lv${lv}`;
        const castleKey = `castle_keep_lv${lv}`;
        softAssert(SPRITE_KEYS.includes(battleKey), `SPRITE_KEYS missing ${battleKey}`);
        softAssert(SPRITE_KEYS.includes(castleKey), `SPRITE_KEYS missing ${castleKey}`);
        softAssert(getBattleKeepSpriteKey(lv) === battleKey, `getBattleKeepSpriteKey(${lv}) expected ${battleKey}`);

        const castlePath = path.join(ROOT_DIR, 'public/sprites', `${castleKey}.webp`);
        const castleStat = await fs.stat(castlePath).catch(() => null);
        softAssert(Boolean(castleStat && castleStat.size > 0), `Missing or empty town sprite ${castleKey}.webp`);

        const battlePath = path.join(ROOT_DIR, 'public/sprites', `${battleKey}.webp`);
        const battleExists = await fs.stat(battlePath).then((s) => s.size > 0).catch(() => false);
        if (!softAssert(battleExists, `Missing or empty battle keep sprite ${battleKey}.webp`)) continue;

        const { data, info } = await sharp(battlePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(
          info.width === 256 && info.height === 256,
          `${battleKey}.webp expected 256x256, got ${info.width}x${info.height}`
        );

        let magentaCount = 0;
        for (let i = 0; i < info.width * info.height; i++) {
          const p = i * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const a = data[p + 3];
          if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) {
            magentaCount++;
          }
        }
        softAssert(magentaCount === 0, `${battleKey}.webp has ${magentaCount} magenta pixels`);

        const anchor = BATTLE_KEEP_PLATFORM_ANCHORS[lv];
        if (softAssert(Boolean(anchor), `Missing BATTLE_KEEP_PLATFORM_ANCHORS[${lv}]`)) {
          const px = Math.max(0, Math.min(info.width - 1, Math.round(anchor.normX * info.width)));
          const py = Math.max(0, Math.min(info.height - 1, Math.round(anchor.normFootY * info.height)));
          const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];

          const aMid = alphaAt(px, py);
          const aLeft = alphaAt(Math.max(0, px - 20), py);
          const aRight = alphaAt(Math.min(info.width - 1, px + 20), py);
          const aSky = alphaAt(px, Math.max(0, py - 72));

          softAssert(aMid > 24, `${battleKey}.webp center foot anchor (${px},${py}) alpha=${aMid} must be > 24`);
          softAssert(aLeft > 24, `${battleKey}.webp left foot support (${px - 20},${py}) alpha=${aLeft} must be > 24`);
          softAssert(aRight > 24, `${battleKey}.webp right foot support (${px + 20},${py}) alpha=${aRight} must be > 24`);
          softAssert(aSky === 0, `${battleKey}.webp overhead sky (${px},${Math.max(0, py - 72)}) alpha=${aSky} must be 0`);
        }

        const cmdPos = getCommanderAnchorPos(lv);
        softAssert(
          cmdPos.x >= 318 && cmdPos.x <= 522 && cmdPos.footY >= 1012 && cmdPos.footY <= 1216,
          `getCommanderAnchorPos(${lv}) (${cmdPos.x.toFixed(1)}, ${cmdPos.footY.toFixed(1)}) must land inside Keep draw box [318..522, 1012..1216]`
        );
        softAssert(
          cmdPos.footY < 1222,
          `getCommanderAnchorPos(${lv}).footY (${cmdPos.footY.toFixed(1)}) must sit above Keep HP bar (1222)`
        );
      }
    });

    // -------------------------------------------------------------------------
    // 10. Track 1 — Arcane Blessings Rework & Hero Skill Button (#7) Contracts
    // -------------------------------------------------------------------------
    await runSuite('10. Track 1 — Arcane Blessings Rework & Hero Skill Button (#7)', async () => {
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const { ROYAL_BLESSINGS, ROYAL_KITS, COMMANDER_DEFS } = dataMod;

      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const assetStudioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/AssetStudio.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      const blessingIds = ROYAL_BLESSINGS.map((b) => b.id);
      softAssert(
        JSON.stringify(blessingIds) ===
          JSON.stringify(['royal_purse', 'windstride_crest', 'masonry_ward', 'crown_tithe']),
        `ROYAL_BLESSINGS IDs mismatch: ${JSON.stringify(blessingIds)}`
      );
      const byId = Object.fromEntries(ROYAL_BLESSINGS.map((b) => [b.id, b]));
      softAssert(/\+1\.5\b[\s\S]*Starting Mana/i.test(byId.royal_purse.desc), `Royal Purse desc mismatch: "${byId.royal_purse.desc}"`);
      softAssert(/15% faster/i.test(byId.windstride_crest.desc) && /15%/.test(byId.windstride_crest.desc), `Windstride Crest desc mismatch: "${byId.windstride_crest.desc}"`);
      softAssert(
        byId.masonry_ward.desc.includes('Royal Keep') && !/Expedition Objective/i.test(byId.masonry_ward.desc),
        `Masonry Ward desc must mention Royal Keep and not Expedition Objective: "${byId.masonry_ward.desc}"`
      );
      softAssert(/\+20%/.test(byId.crown_tithe.desc), `Crown Tithe desc mismatch: "${byId.crown_tithe.desc}"`);

      // Hero Skill #7 data contracts
      softAssert(ROYAL_KITS.crossbow.skillShortLabel === 'Volley', `ROYAL_KITS.crossbow.skillShortLabel expected 'Volley', got '${ROYAL_KITS.crossbow.skillShortLabel}'`);
      softAssert(ROYAL_KITS.longbow.skillShortLabel === 'Rain', `ROYAL_KITS.longbow.skillShortLabel expected 'Rain', got '${ROYAL_KITS.longbow.skillShortLabel}'`);
      softAssert(ROYAL_KITS.warstaff.skillShortLabel === 'Frost', `ROYAL_KITS.warstaff.skillShortLabel expected 'Frost', got '${ROYAL_KITS.warstaff.skillShortLabel}'`);
      softAssert(
        !/disarm\s+Sappers/i.test(ROYAL_KITS.crossbow.skillDesc),
        `ROYAL_KITS.crossbow.skillDesc must not claim "disarm Sappers": "${ROYAL_KITS.crossbow.skillDesc}"`
      );
      for (const [cid, cmd] of Object.entries(COMMANDER_DEFS)) {
        softAssert(
          typeof cmd.activeShortLabel === 'string' && cmd.activeShortLabel.trim().length > 0 && cmd.activeShortLabel.trim().length <= 10,
          `COMMANDER_DEFS.${cid}.activeShortLabel expected concise non-empty label, got "${cmd.activeShortLabel}"`
        );
      }

      // ExpeditionHUD.tsx Hero Skill #7 UI contracts
      softAssert(!expHudSrc.includes("skill1Name.split(' ')[0]"), 'ExpeditionHUD.tsx must replace skill1Name.split truncation');
      softAssert(expHudSrc.includes('{hud.skill1ShortLabel}'), 'ExpeditionHUD.tsx must render {hud.skill1ShortLabel}');
      softAssert(expHudSrc.includes('aria-disabled={onCooldown}'), 'ExpeditionHUD.tsx skill button must use aria-disabled={onCooldown}');
      softAssert(expHudSrc.includes('FREE · AUTO'), 'ExpeditionHUD.tsx skill button must render FREE · AUTO cue');
      softAssert(expHudSrc.includes('skill-cd-sweep'), 'ExpeditionHUD.tsx must render .skill-cd-sweep cooldown overlay');
      softAssert(expHudSrc.includes('skill-tooltip-popover'), 'ExpeditionHUD.tsx must render .skill-tooltip-popover');
      softAssert(expHudSrc.includes('Tap (Space/Q) — Auto-aims densest enemies · 0 Mana'), 'ExpeditionHUD.tsx tooltip must explain Space/Q auto-aim & 0 Mana');
      softAssert(expHudSrc.includes('skill-hint-pill') && expHudSrc.includes('Tap Hero Skill (Free)!'), 'ExpeditionHUD.tsx must render .skill-hint-pill for hud.showSkillHint');
      softAssert(
        /<div className="skill-portrait-box">\s*<CommanderPortrait commanderId=\{hud\.commanderId\}/.test(expHudSrc),
        'ExpeditionHUD.tsx must keep <CommanderPortrait /> visible inside .skill-portrait-box during cooldown'
      );
      softAssert(!assetStudioSrc.includes("activeName.split(' ')[0]"), 'AssetStudio.tsx must use activeShortLabel instead of activeName.split truncation');

      softAssert(cssSrc.includes('.skill-cd-sweep') && cssSrc.includes('.skill-tooltip-popover') && cssSrc.includes('.skill-hint-pill'), 'src/styles.css must define Hero Skill #7 styles');

      // Unified Commanders modal: King / Queen inline Royal Weapon delegation & dynamic kit skillDesc/cooldown (no custom ability names in labels)
      softAssert(
        castleHudSrc.includes("save.equippedCommander === 'monarch'") &&
          castleHudSrc.includes('aria-label="Royal Weapon"') &&
          castleHudSrc.includes('Forge Lv.'),
        'CastleHUD.tsx Commanders spotlight must gate inline Royal Weapon selector to King / Queen'
      );
      softAssert(
        castleHudSrc.includes("activeCmd.id === 'monarch' ? equippedKit.skillDesc : activeCmd.activeDesc") &&
          castleHudSrc.includes("cmd.id === 'monarch' ? equippedKit.skillCooldown : cmd.activeCooldown") &&
          !castleHudSrc.includes('Passive · {activeCmd.passiveName}') &&
          !castleHudSrc.includes('Active · {activeSkillName}'),
        'CastleHUD.tsx Commanders spotlight & roster must display dynamic equippedKit skillDesc/cooldown without custom ability names in labels'
      );
    });

    // -------------------------------------------------------------------------
    // 11. Track 2 — Unified Cards & Deckbuilder UI, Keywords & Modal Scrollbar Contracts (R2)
    // -------------------------------------------------------------------------
    await runSuite('11. Track 2 — Unified Cards & Deckbuilder UI, Keywords & Modal Scrollbars (R2)', async () => {
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const kwMod = await vite.ssrLoadModule('/src/ui/decreeKeywords.tsx');
      const { CARD_DEFS, FACTION_DEFS, COMMANDER_DEFS, ROYAL_KITS } = dataMod;
      const { ALL_CARD_IDS } = saveMod;
      const { tokenizeDecreeDesc, renderHighlightedDecreeDesc } = kwMod;

      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const portraitsSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/Portraits.tsx'), 'utf8');
      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      // Pinned 8-slot mini deck dock + Avg Mana + 1-tap unequip
      softAssert(castleHudSrc.includes('mini-deck-dock') && castleHudSrc.includes('Array.from({ length: 8 }'), 'CastleHUD.tsx must render pinned 8-slot .mini-deck-dock');
      softAssert(castleHudSrc.includes('Avg Mana:') && castleHudSrc.includes('avgMana.toFixed(1)'), 'CastleHUD.tsx must show Avg Mana inside Mini Deck Dock');
      softAssert(/className=\{`mini-deck-slot filled[\s\S]{0,650}onToggleDeckCard\(cid\)/.test(castleHudSrc), 'CastleHUD.tsx mini-deck-slot must support 1-tap unequip via onToggleDeckCard');

      // .mini-deck-slot (62px mobile / 74px desktop) portrait-above-name layout
      softAssert(
        /\.mini-deck-slot\s*\{[^}]*height:\s*62px\s*;/.test(cssSrc) &&
          /@media\s*\(\s*min-width:\s*720px\s*\)\s*\{[\s\S]{0,200}\.mini-deck-slot\s*\{[^}]*height:\s*74px\s*;/.test(cssSrc),
        'src/styles.css .mini-deck-slot must be 62px mobile and 74px desktop (>= 720px)'
      );
      softAssert(
        /\.mini-deck-portrait\s*\{[^}]*width:\s*36px\s*;[^}]*height:\s*36px\s*;[^}]*aspect-ratio:\s*1\s*\/\s*1\s*;/.test(cssSrc) &&
          /@media\s*\(\s*min-width:\s*720px\s*\)\s*\{[\s\S]{0,260}\.mini-deck-portrait\s*\{[^}]*width:\s*46px\s*;[^}]*height:\s*46px\s*;/.test(cssSrc),
        'src/styles.css .mini-deck-portrait must be 36x36 mobile and 46x46 desktop with 1/1 aspect-ratio'
      );
      softAssert(
        /\.mini-deck-name\s*\{[^}]*position:\s*static\s*;/.test(cssSrc),
        'src/styles.css .mini-deck-name must use position: static below the portrait'
      );
      softAssert(
        /<div className="mini-deck-portrait">\s*<CardPortrait cardId=\{cid\} size=\{42\} fluid(?:\s+awakened=\{[^}]+\})?\s*\/>\s*<\/div>\s*<span className="mini-deck-name">/.test(castleHudSrc),
        'CastleHUD.tsx .mini-deck-slot must render .mini-deck-portrait above .mini-deck-name'
      );

      // CardPortrait 1:1 aspect ratio across all branches in Portraits.tsx (re-exported by ExpeditionHUD.tsx) + fluid square containers
      const cardPortraitMatch = portraitsSrc.match(/export const CardPortrait[\s\S]*$/);
      const cardPortraitSrc = cardPortraitMatch ? cardPortraitMatch[0] : '';
      softAssert(Boolean(cardPortraitSrc), 'Could not locate CardPortrait in Portraits.tsx');
      softAssert(
        expHudSrc.includes("from './Portraits'"),
        'ExpeditionHUD.tsx must import CardPortrait & CommanderPortrait from ./Portraits'
      );
      const aspectRatioCount = (cardPortraitSrc.match(/aspectRatio:\s*['"]1\s*\/\s*1['"]/g) ?? []).length;
      softAssert(
        aspectRatioCount >= 5,
        `CardPortrait must enforce aspectRatio: '1 / 1' on building outer/img, spell img/fallback, and unit sprite (found ${aspectRatioCount})`
      );
      for (const sel of ['.card-sprite-portrait', '.mini-deck-portrait', '.battle-card-portrait-wrap', '.shop-card-portrait-btn', '.stats-row-portrait-btn', '.stats-mobile-portrait-btn']) {
        const escaped = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        softAssert(
          new RegExp(`${escaped}\\s*\\{[^}]*aspect-ratio:\\s*1\\s*\\/\\s*1\\s*;`).test(cssSrc),
          `src/styles.css ${sel} must enforce aspect-ratio: 1 / 1`
        );
      }

      // Unified Commanders modal & dock synergy popover (heroesSubView retired in Pass 8)
      softAssert(
        !castleHudSrc.includes('hall-strip') && !castleHudSrc.includes('hallStripExpanded'),
        'CastleHUD.tsx must remove legacy collapsible .hall-strip / hallStripExpanded'
      );
      softAssert(
        !castleHudSrc.includes('heroesSubView') &&
          !castleHudSrc.includes('btn-back-heroes') &&
          castleHudSrc.includes('hero-spotlight-card') &&
          castleHudSrc.includes('heroes-roster-grid') &&
          castleHudSrc.includes('deck-hero-jump-btn') &&
          castleHudSrc.includes('dock-synergy-popover'),
        'CastleHUD.tsx must implement unified Commanders modal, .hero-spotlight-card, .heroes-roster-grid, .deck-hero-jump-btn, and .dock-synergy-popover'
      );

      // 7 primary filter tabs (All, In Deck, 5 Factions)
      softAssert(
        /DECK_FILTER_TABS[\s\S]{0,260}'all'[\s\S]{0,60}'deck'[\s\S]{0,120}ALL_FACTION_IDS/.test(castleHudSrc),
        'CastleHUD.tsx must define 7 DECK_FILTER_TABS (All, In Deck, 5 factions)'
      );

      // 7 canonical role filter chips covering all 40 cards
      softAssert(
        /ROLE_FILTER_OPTIONS[\s\S]{0,450}'tank'[\s\S]{0,80}'swarm'[\s\S]{0,80}'ranged'[\s\S]{0,80}'striker'[\s\S]{0,80}'support'[\s\S]{0,80}'spell'[\s\S]{0,80}'building'/.test(castleHudSrc),
        'CastleHUD.tsx must define 7 canonical ROLE_FILTER_OPTIONS (Tank/Swarm/Ranged/Striker/Support/Spell/Bldg)'
      );
      const roleCounts = { tank: 0, swarm: 0, ranged: 0, striker: 0, support: 0, spell: 0, building: 0 };
      for (const cid of ALL_CARD_IDS) {
        const d = CARD_DEFS[cid];
        if (d.primaryRole && d.primaryRole in roleCounts) {
          roleCounts[d.primaryRole]++;
        }
      }
      const coveredTotal = Object.values(roleCounts).reduce((a, b) => a + b, 0);
      softAssert(coveredTotal === 40, `Expected 40 cards classified across 7 primaryRoles, got ${coveredTotal}`);
      for (const prestigeId of ['human_arbalest', 'elf_shadow_archer', 'orc_bombardier', 'wiz_arcanist']) {
        const d = CARD_DEFS[prestigeId];
        softAssert(Boolean(d && d.kind === 'unit' && d.primaryRole === 'ranged'), `Prestige card ${prestigeId} must classify under primaryRole 'ranged'`);
      }
      softAssert(CARD_DEFS.spartan_oracle?.primaryRole === 'support', `Prestige card spartan_oracle must classify under primaryRole 'support'`);
      for (const [role, cnt] of Object.entries(roleCounts)) {
        softAssert(cnt >= 1, `Role '${role}' must cover >= 1 card (got ${cnt})`);
      }

      // Simple mode: 96-110px portrait button, 28x28 info chip, no .shop-card-faction-dot, inline faction only on All/In Deck, .btn-info-icon >= 44x44
      softAssert(castleHudSrc.includes("useState<CardViewMode>('simple')"), 'CastleHUD.tsx viewMode must default to simple');
      softAssert(
        /\.shop-card-portrait-btn\s*\{[^}]*width:\s*96px\s*;[^}]*height:\s*96px\s*;/.test(cssSrc) &&
          /@media\s*\(\s*min-width:\s*720px\s*\)\s*\{[\s\S]{0,200}\.shop-card-portrait-btn\s*\{[^}]*width:\s*110px\s*;[^}]*height:\s*110px\s*;/.test(cssSrc),
        'src/styles.css .shop-card-portrait-btn must be 96x96 mobile and 110x110 desktop'
      );
      softAssert(
        /className="shop-card-portrait-btn"[\s\S]{0,250}setCardInfoId\(cardId\)[\s\S]{0,250}<CardPortrait cardId=\{cardId\} size=\{110\} fluid(?:\s+awakened=\{[^}]+\})?\s*\/>/.test(castleHudSrc),
        'CastleHUD.tsx Simple mode must render 110px fluid CardPortrait inside clickable .shop-card-portrait-btn'
      );
      softAssert(
        /\.shop-card-info-chip\s*\{[^}]*width:\s*28px\s*;[^}]*height:\s*28px\s*;/.test(cssSrc) &&
          /\.shop-card-info-chip::after\s*\{[^}]*inset:\s*-8px\s*;/.test(cssSrc),
        'src/styles.css .shop-card-info-chip must be 28x28 with inset: -8px touch padding (44x44 effective)'
      );
      softAssert(castleHudSrc.includes('className="shop-card-info-chip"'), 'CastleHUD.tsx must render .shop-card-info-chip');
      softAssert(!castleHudSrc.includes('shop-card-faction-dot') && !cssSrc.includes('shop-card-faction-dot'), 'Legacy .shop-card-faction-dot must be completely removed from CastleHUD.tsx and styles.css');
      softAssert(
        /const showInlineFaction\s*=\s*deckFilterTab === 'all' \|\| deckFilterTab === 'deck'/.test(castleHudSrc) &&
          /\{showInlineFaction\s*&&\s*\(\s*<span\s+className="shop-card-faction-inline"/.test(castleHudSrc),
        'CastleHUD.tsx must render inline faction crest+name only when deckFilterTab is all or deck'
      );
      const infoBtnCssMatch = cssSrc.match(/\.btn\.btn-icon\.btn-info-icon\s*\{([^}]*)\}/);
      const infoBtnCss = infoBtnCssMatch ? infoBtnCssMatch[1] : '';
      softAssert(
        /min-width:\s*44px\s*;/.test(infoBtnCss) && /min-height:\s*44px\s*;/.test(infoBtnCss),
        '.btn.btn-icon.btn-info-icon must retain >= 44x44px min-width/min-height for Armory & Wave Star Milestones'
      );

      // Stats mode: responsive table >= 720px & mobile cards < 720px, sticky header, columns, 50x50 & 60x60 portraits, null-last sort
      softAssert(castleHudSrc.includes('segmented-toggle') && castleHudSrc.includes('Stats'), 'CastleHUD.tsx must provide Simple <-> Stats toggle');
      softAssert(castleHudSrc.includes('compare-drawer') && castleHudSrc.includes('compare-table') && castleHudSrc.includes('Side-by-Side Compare'), 'CastleHUD.tsx must provide 2-card Compare drawer');
      softAssert(castleHudSrc.includes('isNonCombatBuilding') && castleHudSrc.includes("atkSpdDisplay: atkSpd !== null ? `${atkSpd.toFixed(2)}/s` : '—'"), 'CastleHUD.tsx must guard spells and non-combat buildings against division by zero');
      softAssert(
        /\.stats-table-wrap\s*\{\s*display:\s*none\s*;/.test(cssSrc) &&
          /\.stats-mobile-list\s*\{\s*display:\s*flex\s*;/.test(cssSrc) &&
          /@media\s*\(\s*min-width:\s*720px\s*\)\s*\{[\s\S]{0,400}\.stats-table-wrap\s*\{[^}]*display:\s*block\s*;[^}]*overflow-x:\s*clip\s*;/.test(cssSrc) &&
          /@media\s*\(\s*min-width:\s*720px\s*\)\s*\{[\s\S]{0,450}\.stats-mobile-list\s*\{\s*display:\s*none\s*;/.test(cssSrc),
        'src/styles.css must toggle .stats-table-wrap (overflow-x: clip) vs .stats-mobile-list at 720px'
      );
      softAssert(
        /table\.stats-table thead th\s*\{[^}]*position:\s*sticky\s*;[^}]*top:\s*0\s*;/.test(cssSrc),
        'src/styles.css table.stats-table thead th must be position: sticky; top: 0'
      );
      const statsColsMatch = castleHudSrc.match(/<table className="stats-table">[\s\S]*?<thead>([\s\S]*?)<\/thead>/);
      softAssert(Boolean(statsColsMatch), 'CastleHUD.tsx Stats table must declare Card..Range + Actions columns');
      if (statsColsMatch) {
        const block = statsColsMatch[1];
        for (const colLabel of ['Card', 'Mana', 'HP', 'DPS/HPS', 'DMG/Heal', 'Atk Spd', 'Speed', 'Range', 'Actions']) {
          softAssert(block.includes(colLabel), `Stats table header missing column "${colLabel}"`);
        }
      }
      softAssert(
        /\.stats-row-portrait-btn\s*\{[^}]*width:\s*50px\s*;[^}]*height:\s*50px\s*;/.test(cssSrc) &&
          castleHudSrc.includes('className="stats-row-portrait-btn"') &&
          /<CardPortrait cardId=\{cardId\} size=\{50\}(?:\s+awakened=\{[^}]+\})?\s*\/>/.test(castleHudSrc),
        'Desktop Stats table must render 50x50 CardPortrait inside .stats-row-portrait-btn'
      );
      softAssert(
        /\.stats-mobile-portrait-btn\s*\{[^}]*width:\s*60px\s*;[^}]*height:\s*60px\s*;/.test(cssSrc) &&
          castleHudSrc.includes('stats-mobile-card') &&
          castleHudSrc.includes('className="stats-mobile-portrait-btn"') &&
          /<CardPortrait cardId=\{cardId\} size=\{60\}(?:\s+awakened=\{[^}]+\})?\s*\/>/.test(castleHudSrc),
        'Mobile Stats view must render .stats-mobile-card with 60x60 CardPortrait inside .stats-mobile-portrait-btn'
      );
      softAssert(
        /if\s*\(valA === null && valB === null\)\s*return 0;\s*if\s*\(valA === null\)\s*return 1;\s*if\s*\(valB === null\)\s*return -1;/.test(castleHudSrc),
        'CastleHUD.tsx tableSort must sort null metrics to the bottom in both asc and desc'
      );

      // FACTION_DEFS / COMMANDER_DEFS / ROYAL_KITS Subject (Trigger): Effect copy + tokenizeDecreeDesc coverage
      const copyEntries = [];
      for (const [fid, fdef] of Object.entries(FACTION_DEFS)) {
        copyEntries.push([`FACTION_DEFS.${fid}.tier2Desc`, fdef.tier2Desc]);
        copyEntries.push([`FACTION_DEFS.${fid}.tier4Desc`, fdef.tier4Desc]);
        copyEntries.push([`FACTION_DEFS.${fid}.tier6Desc`, fdef.tier6Desc]);
      }
      for (const [cid, cdef] of Object.entries(COMMANDER_DEFS)) {
        copyEntries.push([`COMMANDER_DEFS.${cid}.passiveDesc`, cdef.passiveDesc]);
        copyEntries.push([`COMMANDER_DEFS.${cid}.activeDesc`, cdef.activeDesc]);
      }
      for (const [kid, kdef] of Object.entries(ROYAL_KITS)) {
        copyEntries.push([`ROYAL_KITS.${kid}.skillDesc`, kdef.skillDesc]);
      }

      for (const [label, desc] of copyEntries) {
        softAssert(
          /^[^:()]+(?:\s*\([^()]+\))?:\s+\S+/.test(desc),
          `${label} must match "Subject[ (Trigger)]: Effect" format, got "${desc}"`
        );
        softAssert(
          !/\b(?:KO['’]?d|atk|dmg|CD|min\s+\d+)\b/i.test(desc) && !/\/stack\b/i.test(desc),
          `${label} must be abbreviation-free (no KO'd/atk/dmg/CD/min N//stack): "${desc}"`
        );
        softAssert(
          !/\b(?:always|now)\b/i.test(desc),
          `${label} must not contain "always" or "now": "${desc}"`
        );
        const tokens = tokenizeDecreeDesc(desc);
        softAssert(
          tokens.map((t) => t.text).join('') === desc,
          `tokenizeDecreeDesc round-trip mismatch on ${label}`
        );
        softAssert(
          tokens.some((t) => t.category !== null),
          `tokenizeDecreeDesc matched 0 keywords on ${label}: "${desc}"`
        );
        const html = renderToStaticMarkup(React.createElement('div', null, renderHighlightedDecreeDesc(desc)));
        const stripped = decodeHtmlEntities(html.replace(/^<div>/, '').replace(/<\/div>$/, '').replace(/<[^>]+>/g, ''));
        softAssert(stripped === desc, `renderHighlightedDecreeDesc round-trip mismatch on ${label}`);
      }

      softAssert(
        castleHudSrc.includes('renderHighlightedDecreeDesc(sd.tier2Desc)') &&
          castleHudSrc.includes('renderHighlightedDecreeDesc(sd.tier4Desc)') &&
          castleHudSrc.includes('renderHighlightedDecreeDesc(sd.tier6Desc)') &&
          castleHudSrc.includes('renderHighlightedDecreeDesc(activeCmd.passiveDesc)') &&
          /renderHighlightedDecreeDesc\(\s*formatCommanderActiveDesc\(activeSkillDesc,\s*activeSkillName\)\s*\)/.test(castleHudSrc) &&
          castleHudSrc.includes('renderHighlightedDecreeDesc(cmd.passiveDesc)') &&
          /renderHighlightedDecreeDesc\(\s*formatCommanderActiveDesc\(cmdActiveDesc,\s*cmdActiveName\)\s*\)/.test(castleHudSrc) &&
          castleHudSrc.includes('renderHighlightedDecreeDesc(b.desc)'),
        'CastleHUD.tsx must pass faction, commander, active kit skill, and blessing descriptions through renderHighlightedDecreeDesc'
      );
      softAssert(
        expHudSrc.includes('renderHighlightedDecreeDesc(hud.skill1Desc)'),
        'ExpeditionHUD.tsx must pass hud.skill1Desc through renderHighlightedDecreeDesc'
      );

      // Modal overflow: hidden, .modal-scroll-body, and margin-block: 12px scrollbar track insets
      const modalCardCssMatch = cssSrc.match(/\.modal-card\s*\{([^}]*)\}/);
      const modalCardCss = modalCardCssMatch ? modalCardCssMatch[1] : '';
      softAssert(
        /overflow:\s*hidden\s*;/.test(modalCardCss) &&
          /display:\s*flex\s*;/.test(modalCardCss) &&
          /flex-direction:\s*column\s*;/.test(modalCardCss) &&
          /padding:\s*0\s*;/.test(modalCardCss) &&
          /border-radius:\s*20px\s*;/.test(modalCardCss),
        'src/styles.css .modal-card must define display: flex; flex-direction: column; overflow: hidden; border-radius: 20px; padding: 0'
      );
      softAssert(
        /\.modal-scroll-body\s*\{[^}]*flex:\s*1\s*;[^}]*min-height:\s*0\s*;[^}]*overflow-y:\s*auto\s*;/.test(cssSrc),
        'src/styles.css must define .modal-scroll-body with flex: 1; min-height: 0; overflow-y: auto'
      );
      softAssert(
        (castleHudSrc.match(/className="modal-scroll-body"/g) ?? []).length === 5 &&
          (expHudSrc.match(/className="modal-scroll-body"/g) ?? []).length === 2 &&
          (appSrc.match(/className="modal-scroll-body"/g) ?? []).length === 3,
        'All modals (5 in CastleHUD, 2 in ExpeditionHUD, 3 in App.tsx [Unlock + Pause + Reset Confirm]) must wrap scrollable content in .modal-scroll-body'
      );
      softAssert(
        /\.building-tiers-list::-webkit-scrollbar-track,\s*\.decrees-list::-webkit-scrollbar-track,\s*\.modal-scroll-body::-webkit-scrollbar-track,\s*\.armory-info-popup::-webkit-scrollbar-track\s*\{[^}]*margin-block:\s*12px\s*;/.test(cssSrc),
        'src/styles.css must apply margin-block: 12px to scrollbar track on .building-tiers-list, .decrees-list, .modal-scroll-body, and .armory-info-popup'
      );

      // "i" detail popup outside .modal-card + Escape key support
      const cardsSectionMatch = castleHudSrc.match(/modal === 'cards'[\s\S]*?(?=\{\/\* 2-Step Vertical World Ladder)/);
      const cardsSection = cardsSectionMatch ? cardsSectionMatch[0] : '';
      softAssert(Boolean(cardsSection), 'Could not locate Cards & Deckbuilder modal block in CastleHUD.tsx');
      const cardsPopupCommentIdx = cardsSection.indexOf('Redesigned 2-Column Card Detail & Upgrade Sheet');
      const cardsInfoBackdropIdx = cardsSection.indexOf('className="armory-info-backdrop"');
      softAssert(
        cardsPopupCommentIdx > 0 && cardsInfoBackdropIdx > cardsPopupCommentIdx,
        'CastleHUD.tsx Card "i" detail popup (.armory-info-backdrop) must render outside .modal-card'
      );
      softAssert(
        /cardInfoId !== null[\s\S]{0,80}setCardInfoId\(null\)/.test(castleHudSrc),
        'CastleHUD.tsx must support Escape key dismissal of cardInfoId popup'
      );

      // CSS grid & crisp locked cards (no opacity: 0.85 dimming)
      softAssert(
        /\.card-shop-grid\s*\{[^}]*grid-template-columns:\s*repeat\(\s*2\s*,/.test(cssSrc) &&
          /@media\s*\(\s*min-width:\s*720px\s*\)\s*\{[\s\S]{0,200}\.card-shop-grid\s*\{[^}]*grid-template-columns:\s*repeat\(\s*3\s*,/.test(cssSrc),
        'src/styles.css .card-shop-grid must use 2-col mobile and 3-col desktop (>= 720px)'
      );
      softAssert(
        !/\.shop-card\.locked-card\s*\{[^}]*opacity\s*:/.test(cssSrc),
        'src/styles.css must NOT dim .shop-card.locked-card with opacity'
      );
    });

    // -------------------------------------------------------------------------
    // 12. Citadel Hub Alignment, Silhouette Glow, Empty Plot Hints & Art Unification (R1)
    // -------------------------------------------------------------------------
    await runSuite('12. Citadel Hub Alignment, Glow, Empty Plot Hints & Art Unification (R1)', async () => {
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const { SPRITE_KEYS } = spritesMod;
      const { CASTLE_BUILDINGS } = dataMod;

      const retiredKeys = [
        'prop_monument_plinth',
        'prop_town_wall_straight',
        'prop_town_wall_angled',
        'prop_town_wall_side',
        'prop_town_wall_ruin',
        'prop_town_gate_pier',
        'prop_town_gate_pier_royal',
        'prop_town_grass_tuft',
      ];
      for (const rk of retiredKeys) {
        softAssert(!SPRITE_KEYS.includes(rk), `SPRITE_KEYS must not contain retired coded-SVG key ${rk}`);
        const exists = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${rk}.webp`)).then(() => true).catch(() => false);
        softAssert(!exists, `public/sprites/${rk}.webp must be deleted`);
      }
      for (const rp of [
        'scripts/vector-town',
        'scripts/vector-units',
        'scripts/generate-vector-town.mjs',
        'scripts/generate-pilot-vector-sprites.mjs',
      ]) {
        const exists = await fs.stat(path.join(ROOT_DIR, rp)).then(() => true).catch(() => false);
        softAssert(!exists, `Retired coded-SVG path ${rp} must not exist`);
      }

      softAssert(SPRITE_KEYS.includes('bg_citadel_hub'), 'SPRITE_KEYS must include bg_citadel_hub');
      const hubPath = path.join(ROOT_DIR, 'public/sprites/bg_citadel_hub.webp');
      const hubStat = await fs.stat(hubPath).catch(() => null);
      if (softAssert(Boolean(hubStat && hubStat.size > 60 * 1024), `bg_citadel_hub.webp missing or <= 60KB (${hubStat?.size ?? 0}B)`)) {
        const hubMeta = await sharp(hubPath).metadata();
        softAssert(
          hubMeta.width === 1600 && hubMeta.height === 900,
          `bg_citadel_hub.webp expected 1600x900, got ${hubMeta.width}x${hubMeta.height}`
        );
      }

      const metricsRaw = await fs.readFile(path.join(ROOT_DIR, 'src/game/buildingMetrics.json'), 'utf8');
      const metrics = JSON.parse(metricsRaw);
      const metricKeys = Object.keys(metrics);
      softAssert(metricKeys.length === 35, `src/game/buildingMetrics.json expected 35 entries (30 castle_* + 5 bldg_*), got ${metricKeys.length}`);

      for (const [k, m] of Object.entries(metrics)) {
        softAssert(
          typeof m.baseCenterNormX === 'number' && m.baseCenterNormX > 0.3 && m.baseCenterNormX < 0.7,
          `${k}.baseCenterNormX (${m.baseCenterNormX}) must satisfy 0.3 < baseCenterNormX < 0.7`
        );
        softAssert(
          typeof m.baseCenterNormY === 'number' && m.baseCenterNormY > 0.7 && m.baseCenterNormY < 1.0,
          `${k}.baseCenterNormY (${m.baseCenterNormY}) must satisfy 0.7 < baseCenterNormY < 1.0`
        );
      }

      const castlePrefixes = [
        'castle_keep',
        'castle_forge',
        'castle_masons',
        'castle_warcollege',
        'castle_treasury',
        'castle_spire',
      ];
      const monumentKeys = [
        'bldg_human_shrine',
        'bldg_orc_hut',
        'bldg_elf_watchtower',
        'bldg_spartan_turret',
        'bldg_wiz_manawell',
      ];

      for (const prefix of castlePrefixes) {
        let prevFootprint = 0;
        for (let lv = 1; lv <= 5; lv++) {
          const k = `${prefix}_lv${lv}`;
          const m = metrics[k];
          if (!softAssert(Boolean(m), `buildingMetrics.json missing ${k}`)) continue;
          softAssert(m.width === 256 && m.height === 256, `${k} metric expected 256x256, got ${m.width}x${m.height}`);
          softAssert(m.baseFootprintPx >= 130, `${k}.baseFootprintPx (${m.baseFootprintPx}) must be >= 130`);
          softAssert(m.anchorNormX > 0.3 && m.anchorNormX < 0.7, `${k}.anchorNormX (${m.anchorNormX}) out of range (0.3..0.7)`);
          softAssert(m.anchorNormFootY > 0.85 && m.anchorNormFootY <= 1.0, `${k}.anchorNormFootY (${m.anchorNormFootY}) out of range (0.85..1.0)`);
          if (lv > 1) {
            softAssert(
              m.baseFootprintPx >= prevFootprint - 4,
              `${k}.baseFootprintPx (${m.baseFootprintPx}) must be non-shrinking vs lv${lv - 1} (${prevFootprint})`
            );
          }
          prevFootprint = m.baseFootprintPx;
        }
      }
      softAssert(
        (metrics.castle_spire_lv3?.baseFootprintPx ?? 0) >= 130,
        `castle_spire_lv3.baseFootprintPx expected >= 130, got ${metrics.castle_spire_lv3?.baseFootprintPx}`
      );

      for (const mk of monumentKeys) {
        const m = metrics[mk];
        if (!softAssert(Boolean(m), `buildingMetrics.json missing ${mk}`)) continue;
        softAssert(m.width === 256 && m.height === 256, `${mk} metric expected 256x256, got ${m.width}x${m.height}`);
        softAssert(m.baseFootprintPx >= 130, `${mk}.baseFootprintPx (${m.baseFootprintPx}) must be >= 130`);
      }

      // Check all 35 building .webp files: exact 256x256 dimensions, opaque pixels, zero strict magenta
      const buildingSpriteKeys = [
        ...castlePrefixes.flatMap((p) => [1, 2, 3, 4, 5].map((lv) => `${p}_lv${lv}`)),
        ...monumentKeys,
      ];
      softAssert(buildingSpriteKeys.length === 35, `Expected 35 building sprite specs, got ${buildingSpriteKeys.length}`);

      for (const key of buildingSpriteKeys) {
        const p = path.join(ROOT_DIR, 'public/sprites', `${key}.webp`);
        const exists = await fs.stat(p).then((s) => s.size > 0).catch(() => false);
        if (!softAssert(exists, `Missing or empty building sprite ${key}.webp`)) continue;
        const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(info.width === 256 && info.height === 256, `${key}.webp expected 256x256, got ${info.width}x${info.height}`);

        let opaque = 0;
        let magenta = 0;
        for (let i = 0; i < info.width * info.height; i++) {
          const idx = i * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a > 20) opaque++;
          if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) magenta++;
        }
        softAssert(opaque >= 40, `${key}.webp has too few opaque pixels (${opaque})`);
        softAssert(magenta === 0, `${key}.webp contains ${magenta} magenta-like pixels`);
      }

      // castleScene.ts painted backdrop + baseCenterNorm anchoring + source-in glowMaskCache + zero ground ellipses + locked pads
      const castleSceneSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');

      softAssert(castleSceneSrc.includes("import buildingMetricsJson from './buildingMetrics.json'"), 'castleScene.ts must import buildingMetrics.json');
      softAssert(castleSceneSrc.includes('metric.baseFootprintPx') && castleSceneSrc.includes('metric.anchorNormX') && castleSceneSrc.includes('metric.anchorNormFootY'), 'castleScene.ts must scale and anchor buildings using buildingMetrics');
      softAssert(
        castleSceneSrc.includes('metric.baseCenterNormX') && castleSceneSrc.includes('metric.baseCenterNormY'),
        'castleScene.ts must anchor buildings/monuments using baseCenterNormX and baseCenterNormY'
      );
      softAssert(castleSceneSrc.includes('bg_citadel_hub'), 'castleScene.ts must render painted bg_citadel_hub');
      for (const rk of retiredKeys) {
        softAssert(!castleSceneSrc.includes(rk), `castleScene.ts must not reference retired prop ${rk}`);
      }

      // Shape-matched baseShadowCache + zero ground selection/faction/shadow ellipses
      softAssert(
        castleSceneSrc.includes('glowMaskCache') &&
          castleSceneSrc.includes('getGlowMaskCanvas') &&
          castleSceneSrc.includes("globalCompositeOperation = 'source-in'") &&
          castleSceneSrc.includes('drawSilhouetteGlow'),
        'castleScene.ts must implement offscreen source-in glowMaskCache and drawSilhouetteGlow'
      );
      softAssert(
        (castleSceneSrc.includes('baseShadowCache') ||
          castleSceneSrc.includes('SHARED_BASE_SHADOW_CACHE')) &&
          castleSceneSrc.includes('getBaseShadowCanvas') &&
          castleSceneSrc.includes('#140d08') &&
          /0\.66/.test(castleSceneSrc),
        'castleScene.ts must implement shape-matched SHARED_BASE_SHADOW_CACHE/getBaseShadowCanvas using #140d08 and bottom-34% cutoff (0.66)'
      );
      const drawSingleMatch = castleSceneSrc.match(/private drawSingleBuilding[\s\S]*?(?=\n  private drawUpgradeSparks)/);
      const drawSingleSrc = drawSingleMatch ? drawSingleMatch[0] : '';
      softAssert(Boolean(drawSingleSrc), 'Could not locate drawSingleBuilding in castleScene.ts');
      const singleEllipses = drawSingleSrc.match(/ctx\.ellipse\(/g) ?? [];
      softAssert(
        singleEllipses.length === 0,
        `drawSingleBuilding must draw 0 generic ctx.ellipse calls (uses shape-matched base shadow), found ${singleEllipses.length}`
      );
      const drawMonMatch = castleSceneSrc.match(/private drawFactionMonument[\s\S]*?(?=\n  private drawLockedBuildingPad)/);
      const drawMonSrc = drawMonMatch ? drawMonMatch[0] : '';
      softAssert(Boolean(drawMonSrc), 'Could not locate drawFactionMonument in castleScene.ts');
      const monEllipses = drawMonSrc.match(/ctx\.ellipse\(/g) ?? [];
      softAssert(
        monEllipses.length === 0,
        `drawFactionMonument must draw 0 generic ctx.ellipse calls (uses shape-matched base shadow), found ${monEllipses.length}`
      );

      // R2/R4 road-graph villager state machine & post-entity label overlay (worldH=1620, south_gate=(430,1565))
      softAssert(
        castleSceneSrc.includes('private readonly worldW = 840;') &&
          castleSceneSrc.includes('private readonly worldH = 1620;'),
        'castleScene.ts must use worldW = 840 and worldH = 1620'
      );
      softAssert(
        castleSceneSrc.includes("'walking'") &&
          castleSceneSrc.includes("'entering'") &&
          castleSceneSrc.includes("'inside'") &&
          castleSceneSrc.includes("'exiting'") &&
          castleSceneSrc.includes('unlockedFactions') &&
          /south_gate:\s*\{\s*x:\s*430,\s*y:\s*1565\s*\}/.test(castleSceneSrc),
        'castleScene.ts must implement road-graph villager state machine (walking/entering/inside/exiting), unlockedFactions filtering, and south_gate (430, 1565)'
      );
      softAssert(
        /this\.drawDepthSortedWorld\(ctx\);\s*this\.drawLabelsOverlay\(ctx\);/.test(castleSceneSrc),
        'castleScene.ts must call this.drawLabelsOverlay(ctx) immediately after this.drawDepthSortedWorld(ctx)'
      );

      // Locked crest+lock pads with zero idle text pills
      const drawLockedPadMatch = castleSceneSrc.match(/private drawLockedFactionPad[\s\S]*?(?=\n  private drawFactionMonument)/);
      const drawLockedPadSrc = drawLockedPadMatch ? drawLockedPadMatch[0] : '';
      softAssert(Boolean(drawLockedPadSrc), 'castleScene.ts must define drawLockedFactionPad');
      softAssert(
        drawLockedPadSrc.includes('m.iconKey') &&
          drawLockedPadSrc.includes("spriteRegistry.get('icon_lock')") &&
          /0\.40/.test(drawLockedPadSrc) &&
          !drawLockedPadSrc.includes('fillText'),
        'drawLockedFactionPad must render ~0.40 opacity crest + icon_lock with zero idle text pills'
      );
      softAssert(
        castleHudSrc.includes('selectedLockedFaction') &&
          castleHudSrc.includes('building-drawer') &&
          castleHudSrc.includes('lockedDef.unlockHint') &&
          castleHudSrc.includes('Open Worlds'),
        'CastleHUD.tsx must render locked-faction .building-drawer with unlockHint and "Open Worlds" CTA'
      );
      softAssert(
        appSrc.includes('selectedLockedFaction') && appSrc.includes('setSelectedLockedFaction(factionId)'),
        'App.tsx must wire selectedLockedFaction state in onSelectFactionMonument'
      );

      // Portrait safe-zone bounds & calibrated 11 asymmetric plaza coordinates (worldW=840, worldH=1620)
      const expectedCourtyard = {
        keep: { x: 420, y: 270 },
        warCollege: { x: 185, y: 465 },
        treasury: { x: 240, y: 745 },
        forge: { x: 625, y: 730 },
        masons: { x: 215, y: 1005 },
        spire: { x: 610, y: 990 },
      };
      for (const [id, def] of Object.entries(CASTLE_BUILDINGS)) {
        const { x, y } = def.courtyardPos;
        softAssert(x >= 100 && x <= 740 && y >= 200 && y <= 1450, `CASTLE_BUILDINGS.${id}.courtyardPos (${x},${y}) out of portrait safe bounds`);
        const exp = expectedCourtyard[id];
        softAssert(
          Boolean(exp && x === exp.x && y === exp.y),
          `CASTLE_BUILDINGS.${id}.courtyardPos expected (${exp?.x},${exp?.y}), got (${x},${y})`
        );
      }
      const expectedMonuments = {
        crownward: { x: 645, y: 475, spriteKey: 'bldg_human_shrine', accentColor: '#4aa8ff', iconKey: 'icon_crown' },
        sylvan: { x: 165, y: 1245, spriteKey: 'bldg_elf_watchtower', accentColor: '#34d399', iconKey: 'icon_leaf' },
        solar: { x: 445, y: 1210, spriteKey: 'bldg_spartan_turret', accentColor: '#f5b942', iconKey: 'icon_sun' },
        orcs: { x: 685, y: 1265, spriteKey: 'bldg_orc_hut', accentColor: '#c8523b', iconKey: 'icon_axe' },
        pyre: { x: 315, y: 1415, spriteKey: 'bldg_wiz_manawell', accentColor: '#b388ff', iconKey: 'icon_flame' },
      };
      for (const [fid, exp] of Object.entries(expectedMonuments)) {
        const re = new RegExp(
          `${fid}:\\s*\\{\\s*x:\\s*${exp.x},\\s*y:\\s*${exp.y},\\s*spriteKey:\\s*'${exp.spriteKey}',[\\s\\S]{0,80}accentColor:\\s*'${exp.accentColor}',\\s*iconKey:\\s*'${exp.iconKey}'`
        );
        softAssert(re.test(castleSceneSrc), `castleScene.ts FACTION_MONUMENTS.${fid} must match calibrated plaza coords (${exp.x},${exp.y})`);
      }

      // Check all 16 newly painted extra RPG icons: 128x128, opaque, 0 strict-magenta pixels
      const extraIcons = [
        'icon_spyglass', 'icon_paw', 'icon_heal_gold', 'icon_heal_green',
        'icon_feast', 'icon_hammer', 'icon_dawn_cross', 'icon_gear',
        'icon_hourglass', 'icon_heart', 'icon_flag', 'icon_radius',
        'icon_lock', 'icon_unlock', 'icon_warning', 'icon_pointer',
      ];
      for (const ik of extraIcons) {
        softAssert(SPRITE_KEYS.includes(ik), `SPRITE_KEYS must include ${ik}`);
        const p = path.join(ROOT_DIR, 'public/sprites', `${ik}.webp`);
        const exists = await fs.stat(p).then((s) => s.size > 0).catch(() => false);
        if (!softAssert(exists, `Missing or empty icon sprite ${ik}.webp`)) continue;
        const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(info.width === 128 && info.height === 128, `${ik}.webp expected 128x128, got ${info.width}x${info.height}`);
        let magenta = 0;
        let opaque = 0;
        for (let i = 0; i < info.width * info.height; i++) {
          const idx = i * 4;
          if (data[idx + 3] > 20) opaque++;
          if (data[idx + 3] > 10 && data[idx] > 100 && data[idx + 2] > 100 && data[idx + 1] < Math.min(data[idx], data[idx + 2]) - 35) magenta++;
        }
        softAssert(opaque >= 40, `${ik}.webp opaque pixels too low (${opaque})`);
        softAssert(magenta === 0, `${ik}.webp contains ${magenta} magenta-like pixels`);
      }
    });

    // -------------------------------------------------------------------------
    // 13. Combat Visuals & HUD Polish — Shield Offset, Deploy-Only Arrows & Full-Mana Pulse (R3)
    // -------------------------------------------------------------------------
    await runSuite('13. Combat Visuals & HUD Polish — Shield, Deploy Arrows & Full-Mana Pulse (R3)', async () => {
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const { EXPEDITIONS } = dataMod;

      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      // Calibrated bridge centers & orc_war_marsh crossroadCenter
      const expectedLayouts = {
        elven_greatwood: { laneX: [210, 630] },
        spartan_sun_gorge: { laneX: [238, 596] },
        orc_war_marsh: { laneX: [232, 608], crossroadCenter: { y: 670, pullStrength: 0.52 } },
        wizard_ember_spire: { laneX: [230, 610] },
      };
      for (const [expId, expSpec] of Object.entries(expectedLayouts)) {
        const layout = EXPEDITIONS[expId]?.layout;
        softAssert(
          JSON.stringify(layout?.laneX) === JSON.stringify(expSpec.laneX),
          `EXPEDITIONS.${expId}.layout.laneX expected ${JSON.stringify(expSpec.laneX)}, got ${JSON.stringify(layout?.laneX)}`
        );
        if (expSpec.crossroadCenter) {
          softAssert(
            layout?.crossroadCenter?.y === expSpec.crossroadCenter.y &&
              Math.abs((layout?.crossroadCenter?.pullStrength ?? 0) - expSpec.crossroadCenter.pullStrength) < 0.001,
            `EXPEDITIONS.${expId}.layout.crossroadCenter mismatch: got ${JSON.stringify(layout?.crossroadCenter)}`
          );
        }
      }

      // drawUnits() torso shield formula
      const drawUnitsMatch = engineSrc.match(/private drawUnits[\s\S]*?(?=\n  private drawKOUnits)/);
      const drawUnitsSrc = drawUnitsMatch ? drawUnitsMatch[0] : '';
      softAssert(Boolean(drawUnitsSrc), 'Could not locate drawUnits in expeditionEngine.ts');
      softAssert(
        drawUnitsSrc.includes('const ringTopY = footY - u.radius * 0.42') &&
          drawUnitsSrc.includes('const shieldCy = footY - drawSize * 0.56') &&
          drawUnitsSrc.includes('const shieldR = Math.min(drawSize * 0.40, Math.max(12, ringTopY - shieldCy - 2))') &&
          drawUnitsSrc.includes('ctx.arc(u.x, shieldCy, shieldR, 0, Math.PI * 2)'),
        'drawUnits() must use torso-centered shield ring formula (ringTopY, shieldCy, shieldR) with translucent fill & stroke'
      );

      // drawArenaTerrain() zero unconditional lane chevrons + zero overlapping y=780 drawLaneBuffPill + feathered vertical gradients
      const drawTerrainMatch = engineSrc.match(/private drawArenaTerrain[\s\S]*?(?=\n  private drawRiverAndBridges)/);
      const drawTerrainSrc = drawTerrainMatch ? drawTerrainMatch[0] : '';
      softAssert(Boolean(drawTerrainSrc), 'Could not locate drawArenaTerrain in expeditionEngine.ts');
      softAssert(
        !drawTerrainSrc.includes('drawLaneBuffPill') &&
          !engineSrc.includes('private drawLaneBuffPill') &&
          !/cy\s*=\s*DEPLOY_MAX_Y/.test(drawTerrainSrc) &&
          !/lineTo\(lx\s*\+\s*18/.test(drawTerrainSrc),
        'drawArenaTerrain() must NOT draw overlapping y=780 drawLaneBuffPill or unconditional lane chevrons'
      );
      const drawMechGroundMatch = engineSrc.match(/private drawArenaMechanicsGround[\s\S]*?(?=\n  private drawVolatileKeg)/);
      const drawMechGroundSrc = drawMechGroundMatch ? drawMechGroundMatch[0] : '';
      softAssert(
        drawMechGroundSrc.includes("mechId === 'arcane_leyline'") &&
          drawMechGroundSrc.includes('this.getLaneX(lane, 740)') &&
          drawMechGroundSrc.includes('const ly = 740') &&
          drawMechGroundSrc.includes('HASTE RUNE') &&
          drawMechGroundSrc.includes('WARD RUNE'),
        'drawArenaMechanicsGround() must render arcane_leyline y=740 rune pills'
      );
      softAssert(
        !/rgba\(\s*10\s*,\s*12\s*,\s*16\s*,\s*0\.36\s*\)/.test(drawTerrainSrc) &&
          !/fillStyle\s*=\s*['"]rgba\(\s*10\s*,\s*12\s*,\s*16\s*,\s*0\.42\s*\)['"]/.test(drawTerrainSrc) &&
          drawTerrainSrc.includes('topGrad') &&
          drawTerrainSrc.includes('bottomGrad') &&
          drawTerrainSrc.includes("addColorStop(1, 'rgba(10, 12, 16, 0)')") &&
          drawTerrainSrc.includes("addColorStop(0, 'rgba(10, 12, 16, 0)')"),
        'drawArenaTerrain() must replace flat 0.36/0.42 fillRect overlays with feathered topGrad/bottomGrad fading to rgba(10, 12, 16, 0)'
      );

      // drawEnemyGate() hides spawn counter when toSpawn === 0 (no ALL SPAWNED: 0)
      const drawGateMatch = engineSrc.match(/private drawEnemyGate[\s\S]*?(?=\n  private drawKeepAndTurrets)/);
      const drawGateSrc = drawGateMatch ? drawGateMatch[0] : '';
      softAssert(Boolean(drawGateSrc), 'Could not locate drawEnemyGate in expeditionEngine.ts');
      softAssert(
        drawGateSrc.includes('if (toSpawn > 0)') && !drawGateSrc.includes('ALL SPAWNED: 0'),
        'drawEnemyGate() must guard spawn counter pill with if (toSpawn > 0) and omit ALL SPAWNED: 0'
      );

      // drawDeploymentOverlay() per-kind rules (units/spawners vs stationary buildings vs spells)
      const drawDeployMatch = engineSrc.match(/private drawDeploymentOverlay[\s\S]*?(?=\n  private drawBannerZones)/);
      const drawDeploySrc = drawDeployMatch ? drawDeployMatch[0] : '';
      softAssert(Boolean(drawDeploySrc), 'Could not locate drawDeploymentOverlay in expeditionEngine.ts');
      softAssert(
        /const isLaneCard\s*=\s*def\.kind === 'unit' \|\| \(def\.kind === 'building' && def\.buildingKind === 'spawner'\)/.test(drawDeploySrc) &&
          drawDeploySrc.includes('if (isLaneCard)') &&
          drawDeploySrc.includes('this.getLaneX(lane, cy)'),
        'drawDeploymentOverlay() must render animated getLaneX chevrons ONLY for units and spawner buildings'
      );
      softAssert(
        /else if \(def\.kind === 'building'\)[\s\S]*?if \(def\.buildingKind === 'spawner'\)[\s\S]*?this\.getLaneX\(lane, y\)[\s\S]*?if \(def\.buildingKind !== 'spawner'\)[\s\S]*?setLineDash\(\[8, 6\]\)/.test(drawDeploySrc),
        'drawDeploymentOverlay() must render dashed circular range/aura ring for stationary buildings and lane highlight only for spawners'
      );
      softAssert(
        /if \(def\.kind === 'spell'\)[\s\S]*?ctx\.arc\(px, py, r, 0, Math\.PI \* 2\)/.test(drawDeploySrc),
        'drawDeploymentOverlay() must render only AoE target circle for spells'
      );

      // ExpeditionHUD.tsx & styles.css .mana-bar-wrap.is-full + prefers-reduced-motion
      softAssert(
        /className=\{`mana-bar-wrap \$\{hud\.mana >= hud\.maxMana - 0\.01 \? 'is-full' : ''\}`\}/.test(expHudSrc),
        'ExpeditionHUD.tsx must apply .is-full to .mana-bar-wrap when hud.mana >= hud.maxMana - 0.01'
      );
      softAssert(
        cssSrc.includes('.mana-bar-wrap.is-full .mana-track') &&
          cssSrc.includes('.mana-bar-wrap.is-full .mana-orb') &&
          /@keyframes manaTrackFullPulse[\s\S]*?scale\(1\.035\)/.test(cssSrc) &&
          /@keyframes manaOrbFullPulse[\s\S]*?scale\(1\.09\)/.test(cssSrc) &&
          /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{[\s\S]{0,300}\.mana-bar-wrap\.is-full \.mana-track,\s*\.mana-bar-wrap\.is-full \.mana-orb[\s\S]{0,160}animation:\s*none\s*;/.test(cssSrc),
        'src/styles.css must define .mana-bar-wrap.is-full pulse animations (1.035 track / 1.09 orb) and prefers-reduced-motion fallback'
      );
    });

    // -------------------------------------------------------------------------
    // 14. Uplift Epic Guardrails — Humans-Only Start, 1-to-1 World Unlocks,
    //     Zero ctx.filter, ErrorBoundary & Host 0.0.0.0 Preservation (R1–R5)
    // -------------------------------------------------------------------------
    await runSuite('14. Uplift Epic — Humans-Only Start, 1-to-1 Unlocks, Zero ctx.filter, ErrorBoundary & Host Lock', async () => {
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const {
        STARTER_FACTIONS,
        STARTER_COMMANDERS,
        STARTER_CARDS,
        createDefaultSave,
        getRequiredDeckSize,
      } = saveMod;
      const {
        EXPEDITIONS,
        FACTION_DEFS,
        COMMANDER_DEFS,
        getExpeditionMilestoneUnlocks,
      } = dataMod;

      // Humans-only starters
      softAssert(
        JSON.stringify(STARTER_FACTIONS) === JSON.stringify(['crownward']),
        `STARTER_FACTIONS expected ['crownward'], got ${JSON.stringify(STARTER_FACTIONS)}`
      );
      softAssert(
        JSON.stringify(STARTER_COMMANDERS) === JSON.stringify(['monarch']),
        `STARTER_COMMANDERS expected ['monarch'], got ${JSON.stringify(STARTER_COMMANDERS)}`
      );
      softAssert(
        JSON.stringify(STARTER_CARDS) ===
          JSON.stringify(['guard', 'squire_trio', 'royal_cleric', 'arrow_rain', 'frost_nova']),
        `STARTER_CARDS mismatch: ${JSON.stringify(STARTER_CARDS)}`
      );
      softAssert(getRequiredDeckSize(STARTER_CARDS.length) === 5, 'getRequiredDeckSize(5) must be 5');
      const fresh = createDefaultSave();
      softAssert(
        JSON.stringify(fresh.unlockedFactions) === JSON.stringify(['crownward']) &&
          JSON.stringify(fresh.unlockedCommanders) === JSON.stringify(['monarch']) &&
          JSON.stringify(fresh.equippedDeck) === JSON.stringify(STARTER_CARDS),
        'createDefaultSave() must initialize Humans-only starter progression'
      );

      // 1-to-1 World Ladder unlocks
      softAssert(EXPEDITIONS.elven_greatwood.unlocksFaction === 'sylvan', 'elven_greatwood must unlock sylvan');
      softAssert(EXPEDITIONS.spartan_sun_gorge.unlocksFaction === 'solar', 'spartan_sun_gorge must unlock solar');
      softAssert(EXPEDITIONS.orc_war_marsh.unlocksFaction === 'orcs', 'orc_war_marsh must unlock orcs');
      softAssert(EXPEDITIONS.wizard_ember_spire.unlocksFaction === 'pyre', 'wizard_ember_spire must unlock pyre');

      const w20Elves = getExpeditionMilestoneUnlocks('elven_greatwood', 20);
      softAssert(
        w20Elves.factions.includes('sylvan') &&
          w20Elves.commanders.includes('lyra') &&
          w20Elves.commanders.includes('aurelia') &&
          w20Elves.cards.includes('elf_sprites') &&
          w20Elves.cards.includes('elf_archer'),
        `elven_greatwood W20 unlock mismatch: ${JSON.stringify(w20Elves)}`
      );
      const w30Orcs = getExpeditionMilestoneUnlocks('orc_war_marsh', 30);
      softAssert(
        w30Orcs.factions.includes('orcs') &&
          w30Orcs.commanders.includes('grimgut') &&
          w30Orcs.commanders.includes('tinkerspark') &&
          w30Orcs.cards.includes('goblin_swarm') &&
          w30Orcs.cards.includes('crossbow'),
        `orc_war_marsh W30 unlock mismatch: ${JSON.stringify(w30Orcs)}`
      );
      const w30Pyre = getExpeditionMilestoneUnlocks('wizard_ember_spire', 30);
      softAssert(
        w30Pyre.factions.includes('pyre') &&
          w30Pyre.commanders.includes('ignis') &&
          w30Pyre.commanders.includes('vex') &&
          w30Pyre.cards.includes('wiz_sparks') &&
          w30Pyre.cards.includes('wiz_pyro'),
        `wizard_ember_spire W30 unlock mismatch: ${JSON.stringify(w30Pyre)}`
      );

      softAssert(FACTION_DEFS.orcs.unlockHint.includes('Orc War-Marsh'), `FACTION_DEFS.orcs.unlockHint mismatch: ${FACTION_DEFS.orcs.unlockHint}`);
      softAssert(FACTION_DEFS.pyre.unlockHint.includes('Wizard Ember-Spire'), `FACTION_DEFS.pyre.unlockHint mismatch: ${FACTION_DEFS.pyre.unlockHint}`);
      softAssert(COMMANDER_DEFS.grimgut.unlockHint.includes('Orc War-Marsh'), `COMMANDER_DEFS.grimgut.unlockHint mismatch: ${COMMANDER_DEFS.grimgut.unlockHint}`);
      softAssert(COMMANDER_DEFS.ignis.unlockHint.includes('Wizard Ember-Spire'), `COMMANDER_DEFS.ignis.unlockHint mismatch: ${COMMANDER_DEFS.ignis.unlockHint}`);

      // Zero ctx.filter across src/
      const srcFiles = await walkFiles(path.join(ROOT_DIR, 'src'));
      const ctxFilterHits = [];
      for (const f of srcFiles) {
        if (!/\.(ts|tsx|js|jsx)$/.test(f)) continue;
        const content = await fs.readFile(f, 'utf8');
        const codeOnly = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
        if (/ctx\.filter\b/.test(codeOnly)) {
          ctxFilterHits.push(path.relative(ROOT_DIR, f));
        }
      }
      softAssert(ctxFilterHits.length === 0, `src/ must have 0 ctx.filter usages, found in: ${ctxFilterHits.join(', ')}`);

      // ErrorBoundary wrapping <App />
      const mainSrc = await fs.readFile(path.join(ROOT_DIR, 'src/main.tsx'), 'utf8');
      const ebSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ErrorBoundary.tsx'), 'utf8');
      softAssert(
        mainSrc.includes('ErrorBoundary') && /<ErrorBoundary>\s*<App\s*\/>\s*<\/ErrorBoundary>/.test(mainSrc),
        'src/main.tsx must wrap <App /> in <ErrorBoundary>'
      );
      softAssert(
        ebSrc.includes('getDerivedStateFromError') && ebSrc.includes('componentDidCatch'),
        'src/ui/ErrorBoundary.tsx must implement getDerivedStateFromError and componentDidCatch'
      );

      // WSL2 host 0.0.0.0 preservation check
      const viteCfgSrc = await fs.readFile(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
      const pkgSrc = await fs.readFile(path.join(ROOT_DIR, 'package.json'), 'utf8');
      softAssert(
        /server:\s*\{[\s\S]*host:\s*['"]0\.0\.0\.0['"]/.test(viteCfgSrc) &&
          /preview:\s*\{[\s\S]*host:\s*['"]0\.0\.0\.0['"]/.test(viteCfgSrc),
        "vite.config.ts must preserve host: '0.0.0.0' for server and preview"
      );
      softAssert(
        pkgSrc.includes('vite --host 0.0.0.0') && pkgSrc.includes('vite preview --host 0.0.0.0'),
        'package.json must preserve --host 0.0.0.0 on dev and preview scripts'
      );
    });

    // -------------------------------------------------------------------------
    // 15. 5-Track Update Contracts (R1–R4: Scene Fade, Factions, Heroes & 2-Col Sheet)
    // -------------------------------------------------------------------------
    await runSuite('15. 5-Track R1–R4 Contracts (Loading, Scene Fade, Factions, Heroes Split & 2-Col Upgrade Sheet)', async () => {
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');
      const animMod = await vite.ssrLoadModule('/src/game/animator.ts');
      const castleSceneMod = await vite.ssrLoadModule('/src/game/castleScene.ts');
      const engineMod = await vite.ssrLoadModule('/src/game/expeditionEngine.ts');
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const kwMod = await vite.ssrLoadModule('/src/ui/decreeKeywords.tsx');

      const {
        SPRITE_KEYS,
        WORLD_THUMB_KEYS,
        getPrimaryBattlefrontId,
        getBootCriticalKeys,
        getBootCanvasKeys,
        getBootDomKeys,
        getTier1WarmupKeys,
        spriteRegistry,
      } = spritesMod;
      const {
        isOutlinedSheetCached,
        prewarmOutlinedSheetsAsync,
        clearTintedSheetCache,
      } = animMod;
      const { prewarmCastleBaseShadowsAsync } = castleSceneMod;
      const { collectArenaOutlineSpecs } = engineMod;
      const {
        ALL_FACTION_IDS,
        ALL_COMMANDER_IDS,
        ALL_CARD_IDS,
        createDefaultSave,
      } = saveMod;
      const { FACTION_DEFS, CARD_DEFS, getCardStatsAtLevel } = dataMod;
      const { DECREE_KEYWORD_COLORS } = kwMod;

      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const audioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/audio.ts'), 'utf8');
      const animSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/animator.ts'), 'utf8');
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const portraitsSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/Portraits.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      // Track 1: Sprites, IdleAssetUnpacker, async prewarming, fast 4-SFX audio boot prefetch, .scene-fade-overlay
      softAssert(SPRITE_KEYS.length === 257, `SPRITE_KEYS.length expected 257, got ${SPRITE_KEYS.length}`);
      softAssert(
        typeof spriteRegistry.enqueueIdlePreload === 'function' &&
          typeof spriteRegistry.setIdlePreloadPaused === 'function',
        'SpriteRegistry must expose IdleAssetUnpacker methods enqueueIdlePreload & setIdlePreloadPaused'
      );
      const bootCritical = getBootCriticalKeys(createDefaultSave());
      const bootIcons = bootCritical.filter((k) => k.startsWith('icon_'));
      const tier1Icons = getTier1WarmupKeys(createDefaultSave()).filter((k) => k.startsWith('icon_'));
      softAssert(
        bootCritical.length >= 24 && bootCritical.length <= 28 && bootIcons.length >= 16 && bootIcons.length <= 20,
        `getBootCriticalKeys(default) must stay within 24..28 Citadel keys (got ${bootCritical.length}, icons=${bootIcons.length})`
      );
      softAssert(tier1Icons.length === 48, `getTier1WarmupKeys must include all 48 UI icons, got ${tier1Icons.length}`);

      const defaultSave = createDefaultSave();
      softAssert(getPrimaryBattlefrontId(defaultSave) === 'elven_greatwood', 'Default primary battlefront must be elven_greatwood');
      const activeRunSave = { ...defaultSave, activeRun: { ...defaultSave.activeRun, expeditionId: 'orc_war_marsh', waveNumber: 5, startWave: 1, keepHp: 500, keepMaxHp: 1000, ownedPerks: {}, harvested: { coins: 0, wood: 0, stone: 0, gems: 0 }, runScore: 0, enemiesKilled: 0 } };
      softAssert(getPrimaryBattlefrontId(activeRunSave) === 'orc_war_marsh', 'getPrimaryBattlefrontId must prioritize resumable activeRun');

      softAssert(
        typeof isOutlinedSheetCached === 'function' &&
          typeof prewarmOutlinedSheetsAsync === 'function' &&
          typeof prewarmCastleBaseShadowsAsync === 'function' &&
          typeof collectArenaOutlineSpecs === 'function' &&
          typeof clearTintedSheetCache === 'function',
        'Track 1 async prewarm & outline spec functions must be exported'
      );
      softAssert(
        /export function clearTintedSheetCache\(\):\s*void\s*\{\s*tintSheetCache\.clear\(\);\s*\}/.test(animSrc),
        'clearTintedSheetCache() must clear tintSheetCache ONLY while preserving outlinedSheetCache'
      );
      softAssert(
        audioSrc.includes('BOOT_CORE_SFX_KEYS') &&
          audioSrc.includes('preloadAudioForBoot') &&
          audioSrc.includes('startPostBootIdlePreload') &&
          audioSrc.includes('OfflineAudioContext') &&
          audioSrc.includes('rawAudioBuffers'),
        'audio.ts must implement fast 4-SFX preloadAudioForBoot & startPostBootIdlePreload with OfflineAudioContext & rawAudioBuffers'
      );
      softAssert(
        cssSrc.includes('.scene-fade-overlay') &&
          cssSrc.includes('.scene-fade-overlay.is-visible') &&
          cssSrc.includes('pointer-events: none') &&
          /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]{0,160}\.scene-fade-overlay\s*\{[^}]*transition:\s*none/.test(
            cssSrc
          ),
        'styles.css must define .scene-fade-overlay, .is-visible, pointer-events: none, and prefers-reduced-motion: reduce'
      );
      softAssert(
        appSrc.includes('scene-fade-overlay') &&
          appSrc.includes('sceneFadeVisible') &&
          appSrc.includes('getBootCanvasKeys') &&
          appSrc.includes('getBootDomKeys') &&
          appSrc.includes('getTier1WarmupKeys') &&
          appSrc.includes('preloadAudioForBoot') &&
          appSrc.includes('startPostBootIdlePreload') &&
          appSrc.includes('Loading Citadel & Troops...') &&
          appSrc.includes('Forging Shields & Shadows...') &&
          appSrc.includes('Opening Citadel Gates...') &&
          appSrc.includes('enqueueIdlePreload') &&
          appSrc.includes('setIdlePreloadPaused'),
        'App.tsx must wire .scene-fade-overlay, parallel Citadel boot keys, post-boot Tier 1 warmup, and idle unpacker pause/enqueue'
      );
      softAssert(
        castleHudSrc.includes('WORLD_THUMB_KEYS[expId]') &&
          castleHudSrc.includes("startingExpedition ? 'Preparing...' : 'Start Wave 1 Battle"),
        'CastleHUD.tsx must use WORLD_THUMB_KEYS[expId] for Worlds cards and Preparing... label on Tutorial start'
      );

      // Track 2: World-aligned faction order, canonical palette, keywords, CSS frames & decree chip
      softAssert(
        JSON.stringify(ALL_FACTION_IDS) === JSON.stringify(['crownward', 'sylvan', 'solar', 'orcs', 'pyre']),
        `ALL_FACTION_IDS world-aligned order mismatch: ${JSON.stringify(ALL_FACTION_IDS)}`
      );
      softAssert(
        JSON.stringify(ALL_COMMANDER_IDS) ===
          JSON.stringify(['monarch', 'aurelia', 'lyra', 'oakheart', 'leos', 'solon', 'grimgut', 'tinkerspark', 'ignis', 'vex']),
        `ALL_COMMANDER_IDS world-aligned order mismatch: ${JSON.stringify(ALL_COMMANDER_IDS)}`
      );
      const factionOrderSeen = [];
      for (const cid of ALL_CARD_IDS) {
        const f = CARD_DEFS[cid].faction;
        if (factionOrderSeen[factionOrderSeen.length - 1] !== f) factionOrderSeen.push(f);
      }
      softAssert(
        JSON.stringify(factionOrderSeen) === JSON.stringify(ALL_FACTION_IDS),
        `ALL_CARD_IDS must be grouped in world-aligned faction order, got ${JSON.stringify(factionOrderSeen)}`
      );
      const expectedPalette = {
        crownward: { accentColor: '#4aa8ff', textColor: '#6ec0ff' },
        sylvan: { accentColor: '#34d399', textColor: '#4ee5ad' },
        solar: { accentColor: '#f5b942', textColor: '#ffd066' },
        orcs: { accentColor: '#c8523b', textColor: '#e6765f' },
        pyre: { accentColor: '#b388ff', textColor: '#c8a6ff' },
      };
      for (const [fid, exp] of Object.entries(expectedPalette)) {
        const fdef = FACTION_DEFS[fid];
        softAssert(
          fdef.accentColor === exp.accentColor && fdef.textColor === exp.textColor,
          `FACTION_DEFS.${fid} palette mismatch: got ${fdef.accentColor}/${fdef.textColor}`
        );
        softAssert(
          castleHudSrc.includes(`accent: '${exp.accentColor}'`) || fid === 'crownward',
          `CastleHUD.tsx WORLD_BIOME_THEME missing canonical accent ${exp.accentColor} for ${fid}`
        );
      }
      for (const cid of ALL_CARD_IDS) {
        const cdef = CARD_DEFS[cid];
        softAssert(
          cdef.accentColor === FACTION_DEFS[cdef.faction].accentColor,
          `CARD_DEFS.${cid}.accentColor (${cdef.accentColor}) must equal FACTION_DEFS.${cdef.faction}.accentColor (${FACTION_DEFS[cdef.faction].accentColor})`
        );
      }
      softAssert(
        DECREE_KEYWORD_COLORS.entity === '#cbd5e1' &&
          DECREE_KEYWORD_COLORS.faction_crownward === '#6ec0ff' &&
          DECREE_KEYWORD_COLORS.faction_sylvan === '#4ee5ad' &&
          DECREE_KEYWORD_COLORS.faction_solar === '#ffd066' &&
          DECREE_KEYWORD_COLORS.faction_orcs === '#e6765f' &&
          DECREE_KEYWORD_COLORS.faction_pyre === '#c8a6ff',
        `decreeKeywords.tsx canonical colors mismatch: ${JSON.stringify(DECREE_KEYWORD_COLORS)}`
      );
      softAssert(
        cssSrc.includes('.faction-frame-crownward') &&
          cssSrc.includes('.faction-frame-sylvan') &&
          cssSrc.includes('.faction-frame-solar') &&
          cssSrc.includes('.faction-frame-orcs') &&
          cssSrc.includes('.faction-frame-pyre') &&
          cssSrc.includes('.shop-card-equipped-badge') &&
          !/\.shop-card\.in-deck\s*\{[^}]*border-color:\s*rgba\(\s*82\s*,\s*169/.test(cssSrc) &&
          !expHudSrc.includes('perk-faction-chip') &&
          cssSrc.includes('.decree-role-icon') &&
          portraitsSrc.includes('showFactionCrest') &&
          portraitsSrc.includes('showFactionFrame'),
        'styles.css, Portraits.tsx & ExpeditionHUD.tsx must define faction frames, equipped check badge, no blue border overwrite, no header faction chips, and inline role icons'
      );

      // Track 3: Heroes / Armory Split
      softAssert(
        /<GameIcon id="swords" size=\{18\} \/>\s*Heroes/.test(castleHudSrc) &&
          !/<GameIcon id="swords" size=\{18\} \/>\s*Armory/.test(castleHudSrc),
        'Citadel bottom dock button must be renamed from Armory to Heroes'
      );

      // Track 4: Role Icons, Combined Squad Stats, 5-Star Pips, 2-Column Upgrade Sheet & Non-Doubling Buildings
      softAssert(
        castleHudSrc.includes('function getCardRoleIcon') &&
          castleHudSrc.includes('ROLE_META[def.primaryRole].icon') &&
          castleHudSrc.includes("dmgLabel: isSapper ? 'Blast DMG' : isHealer ? 'Heal' : 'DMG'") &&
          castleHudSrc.includes("dpsLabel: isSapper ? 'Blast' : isHealer ? 'HPS' : 'DPS'") &&
          castleHudSrc.includes('totalHp') &&
          castleHudSrc.includes('totalDmg') &&
          castleHudSrc.includes('card-star-pips') &&
          castleHudSrc.includes('shop-card-count-badge') &&
          castleHudSrc.includes('shop-card-upgrade-pip') &&
          castleHudSrc.includes('card-upgrade-table') &&
          castleHudSrc.includes('★★★★★ MAX') &&
          castleHudSrc.includes('Unlocks Next!'),
        'CastleHUD.tsx must implement getCardRoleIcon, royal_cleric Heal/HPS, combined squad stats, 5-star pips, portrait ×N, ↑ pip, and 2-col upgrade sheet'
      );
      softAssert(
        !engineSrc.includes('elfLv5Spd'),
        'expeditionEngine.ts spawnPlayerBuilding() must not double-apply elfLv5Spd (handled by getCardStatsAtLevel)'
      );
      const shrineLv5 = getCardStatsAtLevel('human_shrine', 5);
      const watchLv5 = getCardStatsAtLevel('elf_watchtower', 5);
      const turretLv5 = getCardStatsAtLevel('spartan_turret', 5);
      softAssert(
        shrineLv5.attackRange === Math.round(CARD_DEFS.human_shrine.attackRange * 1.25) &&
          Math.abs(watchLv5.attackCooldown - CARD_DEFS.elf_watchtower.attackCooldown / 1.25) < 1e-6 &&
          turretLv5.splashRadius === Math.round((CARD_DEFS.spartan_turret.splashRadius ?? 0) * 1.25),
        'getCardStatsAtLevel Lv.5 must include human_shrine range, elf_watchtower cooldown, and spartan_turret splashRadius bonuses'
      );
    });

    // -------------------------------------------------------------------------
    // 16. Pass 3 Contracts (Sliders, FactionManaBadge, Role Labels, Ascended & Merging)
    // -------------------------------------------------------------------------
    await runSuite('16. Pass 3 Contracts (Sliders, FactionManaBadge, Role Labels, 18 Ascended & Unit Merging)', async () => {
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const animMod = await vite.ssrLoadModule('/src/game/animator.ts');
      const fmbMod = await vite.ssrLoadModule('/src/ui/FactionManaBadge.tsx');
      const castleHudMod = await vite.ssrLoadModule('/src/ui/CastleHUD.tsx');
      const audioMod = await vite.ssrLoadModule('/src/game/audio.ts');

      const { ALL_FACTION_IDS, ALL_ASCENDED_PERK_IDS, createDefaultSave } = saveMod;
      const { PERK_DEFS, ASCENDED_PERK_DEFS, ALL_PERK_DEFS, PERK_TREE_TAGS, getPerkDefById, computeTreePoints } = dataMod;
      const { getGroundShadowStamp, getTeamRingStamp, getShieldBubbleStamp } = animMod;
      const { FactionManaBadge } = fmbMod;
      const { getShortRoleLabel } = castleHudMod;
      const { soundEngine } = audioMod;

      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
      const animSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/animator.ts'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      // R1: Volume sliders, saveSchema fields & audio compatibility
      const def = createDefaultSave();
      softAssert(
        def.musicVolume === 1 &&
          def.sfxVolume === 1 &&
          def.userMusicMuted === false &&
          def.userSfxMuted === false &&
          def.userAudioMuted === false &&
          Array.isArray(def.discoveredAscendedIds) &&
          def.discoveredAscendedIds.length === 0,
        'createDefaultSave() must define musicVolume=1, sfxVolume=1, discoveredAscendedIds=[] and mute compatibility booleans'
      );
      softAssert(
        typeof soundEngine.setUserMusicVolume === 'function' &&
          typeof soundEngine.setUserSfxVolume === 'function' &&
          typeof soundEngine.setUserMusicMuted === 'function' &&
          typeof soundEngine.setUserSfxMuted === 'function' &&
          typeof soundEngine.playAscendedDiscovery === 'function',
        'soundEngine must expose volume, mute, and playAscendedDiscovery APIs'
      );
      softAssert(
        (castleHudSrc.match(/className="audio-slider-row"/g) ?? []).length >= 2 &&
          (appSrc.match(/className="audio-slider-row"/g) ?? []).length >= 2 &&
          cssSrc.includes('.audio-slider-row'),
        'CastleHUD.tsx, App.tsx, and styles.css must render .audio-slider-row Music/SFX sliders'
      );

      // R2: FactionManaBadge, zero .faction-crest-micro portrait overlays, getShortRoleLabel
      softAssert(typeof FactionManaBadge === 'function', 'FactionManaBadge.tsx must export FactionManaBadge');
      const paths = new Set();
      for (const fid of ALL_FACTION_IDS) {
        const html = renderToStaticMarkup(React.createElement(FactionManaBadge, { faction: fid, cost: 4, size: 23 }));
        const m = html.match(/<path[^>]*\bd="([^"]+)"/);
        softAssert(html.includes('<svg') && html.includes(`data-faction="${fid}"`) && Boolean(m), `FactionManaBadge missing SVG for ${fid}`);
        if (m) paths.add(m[1]);
      }
      softAssert(paths.size === 5, `FactionManaBadge must render 5 distinct silhouettes, got ${paths.size}`);
      const battlePortraitMatch = expHudSrc.match(/<div className="battle-card-portrait-wrap">[\s\S]*?<\/div>/);
      const shopPortraitMatches = [...castleHudSrc.matchAll(/<div className="shop-card-portrait-wrap">[\s\S]*?<\/div>/g)].map((m) => m[0]);
      const statsMobileMatch = castleHudSrc.match(/className=\{`stats-mobile-card[\s\S]*?<\/div>\s*\)\s*;\s*\}\)\}/);
      softAssert(
        Boolean(battlePortraitMatch) &&
          !battlePortraitMatch[0].includes('faction-crest-micro') &&
          !battlePortraitMatch[0].includes('showFactionCrest') &&
          shopPortraitMatches.length >= 2 &&
          shopPortraitMatches.every((b) => !b.includes('faction-crest-micro') && !b.includes('showFactionCrest')) &&
          Boolean(statsMobileMatch) &&
          !statsMobileMatch[0].includes('faction-crest-micro') &&
          !statsMobileMatch[0].includes('showFactionCrest') &&
          expHudSrc.includes('FactionManaBadge') &&
          castleHudSrc.includes('FactionManaBadge'),
        'ExpeditionHUD.tsx & CastleHUD.tsx must use <FactionManaBadge> and remove .faction-crest-micro portrait overlays from .battle-card-portrait-wrap, .shop-card-portrait-wrap, and .stats-mobile-card'
      );
      softAssert(
        typeof getShortRoleLabel === 'function' && castleHudSrc.includes('{getShortRoleLabel(def)}'),
        'CastleHUD.tsx must export and render getShortRoleLabel(def)'
      );

      // R3/R4: PERK_DEFS === 40, ASCENDED_PERK_DEFS === 18, ALL_PERK_DEFS === 58, UI & Discovery FX
      softAssert(PERK_DEFS.length === 40, `PERK_DEFS.length must remain 40, got ${PERK_DEFS.length}`);
      softAssert(ALL_ASCENDED_PERK_IDS.length === 18, `ALL_ASCENDED_PERK_IDS.length must be 18, got ${ALL_ASCENDED_PERK_IDS.length}`);
      softAssert(ASCENDED_PERK_DEFS.length === 18, `ASCENDED_PERK_DEFS.length must be 18, got ${ASCENDED_PERK_DEFS.length}`);
      softAssert(ALL_PERK_DEFS.length === 58, `ALL_PERK_DEFS.length must be 58, got ${ALL_PERK_DEFS.length}`);
      softAssert(
        typeof getPerkDefById === 'function' &&
          typeof computeTreePoints === 'function' &&
          PERK_DEFS.every((p) => Array.isArray(PERK_TREE_TAGS[p.id])),
        'data.ts must export getPerkDefById, computeTreePoints, and PERK_TREE_TAGS for all 40 base decrees'
      );
      softAssert(
        expHudSrc.includes('ALL_PERK_DEFS') &&
          expHudSrc.includes('is-ascended') &&
          expHudSrc.includes('is-new-discovery') &&
          expHudSrc.includes('discoveredAscendedCount') &&
          cssSrc.includes('ascendedBorderPulse') &&
          cssSrc.includes('ascendedSheenSweep'),
        'ExpeditionHUD.tsx & styles.css must support ALL_PERK_DEFS lookup, Ascended discovery FX, and Discovered X/18 badge'
      );
      softAssert(
        engineSrc.includes('frenzyMult += surgeBonus') &&
          engineSrc.includes('+ Royal Frenzy') &&
          engineSrc.includes('applyMitigatedProcDamage'),
        'expeditionEngine.ts must use additive Royal Frenzy and applyMitigatedProcDamage for Ascended hooks'
      );

      // R5: Unit merging & stamp helpers
      softAssert(
        engineSrc.includes('tryMergePlayerUnits') &&
          typeof getGroundShadowStamp === 'function' &&
          typeof getTeamRingStamp === 'function' &&
          typeof getShieldBubbleStamp === 'function' &&
          animSrc.includes('scratchHighlightCanvas'),
        'expeditionEngine.ts & animator.ts must implement tryMergePlayerUnits, cached stamps, and baked rim highlight'
      );

      // Hygiene: zero forbidden "Waa..." term & zero ctx.filter across src/
      const bannedWordRe = new RegExp('waa' + 'agh', 'i');
      const srcFiles = await walkFiles(path.join(ROOT_DIR, 'src'));
      const bannedHits = [];
      const ctxFilterHits = [];
      for (const f of srcFiles) {
        if (!/\.(ts|tsx|js|jsx|css)$/.test(f)) continue;
        const text = await fs.readFile(f, 'utf8');
        const codeOnly = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
        if (bannedWordRe.test(text)) bannedHits.push(path.relative(ROOT_DIR, f));
        if (/ctx\.filter\b/.test(codeOnly)) ctxFilterHits.push(path.relative(ROOT_DIR, f));
      }
      softAssert(bannedHits.length === 0, `src/ must contain 0 occurrences of forbidden term, found in: ${bannedHits.join(', ')}`);
      softAssert(ctxFilterHits.length === 0, `src/ must contain 0 ctx.filter usages, found in: ${ctxFilterHits.join(', ')}`);
    });

    // -------------------------------------------------------------------------
    // 17. Pass 4 Contracts (Fast Audio Boot, Fade Overlay, Monarch Outline,
    //     Pure-Fill FactionManaBadge, Auto-Banking, Costs/Trader, Mastery & Museum)
    // -------------------------------------------------------------------------
    await runSuite('17. Pass 4 Contracts (Fast Boot, Fade, Monarch Outline, Pure-Fill Badges, Auto-Banking, Trader, Mastery & Museum)', async () => {
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const audioMod = await vite.ssrLoadModule('/src/game/audio.ts');
      const animMod = await vite.ssrLoadModule('/src/game/animator.ts');
      const fmbMod = await vite.ssrLoadModule('/src/ui/FactionManaBadge.tsx');

      const {
        ALL_FACTION_IDS,
        ALL_RELIC_IDS,
        VALID_RELIC_IDS,
        getMaxEquippedRelics,
        createDefaultSave,
      } = saveMod;
      const {
        CASTLE_BUILDINGS,
        ROYAL_TRADER_OFFERS,
        FACTION_MASTERY_DEFS,
        RELIC_DEFS,
        getRelicDefById,
        getRelicDropChance,
        getRelicsForWorld,
        formatCompactNumber,
        WORLD_ORDER,
      } = dataMod;
      const { BOOT_CORE_SFX_KEYS } = audioMod;
      const { getOutlinedStaticSprite } = animMod;
      const { FactionManaBadge } = fmbMod;

      const saveSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/saveSchema.ts'), 'utf8');
      const dataSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/data.ts'), 'utf8');
      const audioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/audio.ts'), 'utf8');
      const animSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/animator.ts'), 'utf8');
      const monarchSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/monarchRenderer.ts'), 'utf8');
      const fmbSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/FactionManaBadge.tsx'), 'utf8');
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
      const castleSceneSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const portraitsSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/Portraits.tsx'), 'utf8');
      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      // 1. Track A: CloudCurtain deleted, .scene-fade-overlay present, fast 4-SFX boot, Monarch static outline, Wave N/100 & 1_000 formatCompactNumber
      const cloudTsxExists = await fs.stat(path.join(ROOT_DIR, 'src/ui/CloudCurtain.tsx')).then(() => true).catch(() => false);
      const cloudCssExists = await fs.stat(path.join(ROOT_DIR, 'src/ui/CloudCurtain.css')).then(() => true).catch(() => false);
      softAssert(!cloudTsxExists && !cloudCssExists, 'src/ui/CloudCurtain.tsx and src/ui/CloudCurtain.css must be deleted');
      softAssert(
        !/CloudCurtain|cloud-reveal|cloudBank/.test(appSrc) &&
          !/CloudCurtain|cloud-reveal|cloudBank/.test(cssSrc),
        'App.tsx and styles.css must remove all CloudCurtain references and .cloud-* rules'
      );
      softAssert(
        cssSrc.includes('.scene-fade-overlay') &&
          cssSrc.includes('.scene-fade-overlay.is-visible') &&
          /transition:\s*opacity\s+220ms\s+ease-out/.test(cssSrc) &&
          /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]{0,160}\.scene-fade-overlay\s*\{[^}]*transition:\s*none/.test(
            cssSrc
          ) &&
          appSrc.includes('className={`scene-fade-overlay ${sceneFadeVisible ? \'is-visible\' : \'\'}`}') &&
          appSrc.includes('prefersReducedMotionEnabled'),
        'App.tsx and styles.css must mount .scene-fade-overlay inside .game-shell with 220ms opacity transition and reduced-motion skip'
      );

      softAssert(
        JSON.stringify(BOOT_CORE_SFX_KEYS) ===
          JSON.stringify(['ui_click', 'ui_deny', 'scroll_open', 'jingle_upgrade']) &&
          audioSrc.includes('bootSettled') &&
          audioSrc.includes('1200') &&
          audioSrc.includes('startPostBootIdlePreload') &&
          appSrc.includes('soundEngine.startPostBootIdlePreload()'),
        'audio.ts & App.tsx must implement 4-SFX BOOT_CORE_SFX_KEYS preloadAudioForBoot (1200ms timeout) + startPostBootIdlePreload()'
      );

      softAssert(
        typeof getOutlinedStaticSprite === 'function' &&
          animSrc.includes('export function getOutlinedStaticSprite') &&
          animSrc.includes('static:${cacheKey}:${rimColor}') &&
          /getOutlinedStaticSprite\(\s*readySprite\b/.test(monarchSrc),
        'animator.ts & monarchRenderer.ts must export and use getOutlinedStaticSprite with #ffd54f outline in drawReadyMonarchSprite'
      );

      softAssert(
        expHudSrc.includes('Wave {hud.waveNumber}/100') &&
          expHudSrc.includes('Wave {hud.bossChest.waveNumber} War Chest') &&
          expHudSrc.includes('`Wave ${hud.bossChest.waveNumber} checkpoint unlocked · Wave loot auto-banked to Royal Treasury.`') &&
          expHudSrc.includes("finalResult.checkpointsUnlocked.map((w) => `Wave ${w}`).join(', ')") &&
          !/["'`]W(?:\{hud\.|\$\{)/.test(expHudSrc) &&
          !/<span>W\{/.test(expHudSrc),
        'ExpeditionHUD.tsx must replace all 4 legacy "W{n}" UI strings with "Wave N..." copy'
      );
      softAssert(
        cssSrc.includes('.battle-top-bar .wave-intel-btn') &&
          cssSrc.includes('.battle-top-bar .wave-progress-pill') &&
          /\.wave-intel-btn[\s\S]{0,160}white-space:\s*nowrap/.test(cssSrc) &&
          dataSrc.includes('if (abs < 1_000)'),
        'styles.css must tighten wave pills for single-row Wave 100/100 and data.ts must use 1_000 compact threshold'
      );
      softAssert(
        formatCompactNumber(999) === '999' &&
          formatCompactNumber(1000) === '1.0k' &&
          formatCompactNumber(1163) === '1.1k' &&
          formatCompactNumber(12400) === '12k' &&
          formatCompactNumber(1250000) === '1.2M',
        'formatCompactNumber must truncate down starting at 1_000'
      );

      // 2. Track B: FactionManaBadge Pure Faction Fill (no blue inner circle)
      softAssert(
        !fmbSrc.includes('CORE_CENTER_Y') &&
          !fmbSrc.includes('CORE_RADIUS') &&
          !fmbSrc.includes('#3898ff') &&
          !fmbSrc.includes('#1b5ec7') &&
          fmbSrc.includes('FACTION_GRADIENTS') &&
          fmbSrc.includes('CROWN_PEARLS') &&
          fmbSrc.includes('ORC_HANDLE_STUBS') &&
          fmbSrc.includes('PYRE_INNER_FLAME_PATH') &&
          fmbSrc.includes('dy="0.35em"'),
        'FactionManaBadge.tsx must use Pure Faction Fill gradients, optical dy="0.35em" centering, and zero inner blue circle'
      );
      for (const fid of ALL_FACTION_IDS) {
        const html = renderToStaticMarkup(React.createElement(FactionManaBadge, { faction: fid, cost: 4, size: 28 }));
        const hasGrad = /<linearGradient[^>]*>[\s\S]*?<stop[^>]*stop-color=/.test(html);
        const hasUrlPath = /<path[^>]*\bd="[^"]+"[^>]*\bfill="url\(#fmb-grad-/.test(html);
        softAssert(
          hasGrad && hasUrlPath && !html.includes('#3898ff') && !html.includes('#1b5ec7'),
          `FactionManaBadge SSR output for ${fid} must use <linearGradient> + fill="url(#...)" with zero inner blue circle`
        );
      }

      // 3. Tracks C & D: Auto-banking, Steepened Lv.4-5 Costs & Royal Trader
      softAssert(
        saveSrc.includes('bankedHarvested?: Resources') &&
          saveSrc.includes('phoenixFeatherUsed?: boolean') &&
          engineSrc.includes('private bankedHarvested') &&
          engineSrc.includes('consumeUnbankedDelta') &&
          engineSrc.includes('unbankedDelta') &&
          appSrc.includes('result.unbankedDelta !== undefined ? result.unbankedDelta : result.harvested') &&
          appSrc.includes('Wave loot auto-banked to Royal Treasury'),
        'saveSchema.ts, expeditionEngine.ts, and App.tsx must implement immediate wave-clear auto-banking with zero double-crediting'
      );

      softAssert(
        Array.isArray(ROYAL_TRADER_OFFERS) &&
          ROYAL_TRADER_OFFERS.length === 5 &&
          JSON.stringify(ROYAL_TRADER_OFFERS.map((o) => o.id)) ===
            JSON.stringify(['wood_to_stone', 'stone_to_wood', 'wood_to_coins', 'stone_to_coins', 'coins_to_gem']),
        'data.ts must export all 5 ROYAL_TRADER_OFFERS'
      );
      softAssert(
        CASTLE_BUILDINGS.keep.upgradeCosts[2].coins === 190 &&
          CASTLE_BUILDINGS.keep.upgradeCosts[3].coins === 500 &&
          CASTLE_BUILDINGS.spire.upgradeCosts[3].gems === 18 &&
          CASTLE_BUILDINGS.keep.upgradeCosts[0].coins === 35 &&
          CASTLE_BUILDINGS.keep.upgradeCosts[1].coins === 70,
        'CASTLE_BUILDINGS must preserve Lv.1-3 costs while steepening Lv.3->4 and Lv.4->5 costs'
      );
      softAssert(
        castleHudSrc.includes("treasuryTab === 'trader'") &&
          castleHudSrc.includes('ROYAL_TRADER_OFFERS') &&
          castleHudSrc.includes('onTradeResource') &&
          appSrc.includes('handleTradeResource'),
        'CastleHUD.tsx & App.tsx must wire Royal Trader tab & 1x/5x trade handler inside Royal Treasury'
      );

      // 4. Track E: Faction Mastery Halls (Lv.1-5)
      softAssert(
        Object.keys(FACTION_MASTERY_DEFS).length === 5 &&
          ALL_FACTION_IDS.every((fid) => FACTION_MASTERY_DEFS[fid]?.maxLevel === 5 && FACTION_MASTERY_DEFS[fid]?.upgradeCosts.length === 4),
        'FACTION_MASTERY_DEFS must define Lv.1-5 halls & 4 upgradeCosts for all 5 factions'
      );
      softAssert(
        engineSrc.includes('getFactionMasteryLevel') &&
          !engineSrc.includes('getFactionMasteryStatMult') &&
          engineSrc.includes('isFactionMasteryLv3Active') &&
          engineSrc.includes('elfFirstMarkUsed') &&
          (engineSrc.includes('13225') || engineSrc.includes("isFactionMasteryLv3Active('solar') ? 115 : 95")) &&
          castleSceneSrc.includes('Lv.${masteryLv}') &&
          castleSceneSrc.includes('ctx.measureText(label)') &&
          castleHudSrc.includes('faction-hall-drawer') &&
          castleHudSrc.includes('onUpgradeFactionMastery') &&
          appSrc.includes('selectedFactionHall') &&
          appSrc.includes('handleUpgradeFactionMastery'),
        'Engine, CastleScene, CastleHUD, and App must implement Faction Mastery Halls Lv.1-5 and dynamic monument hitboxes'
      );

      // 5. Track F: Royal Museum, 13 Boss Relics & Single-Row Mobile Dock
      softAssert(
        ALL_RELIC_IDS.length === 13 &&
          RELIC_DEFS.length === 13 &&
          VALID_RELIC_IDS.size === 13 &&
          getMaxEquippedRelics(3) === 2 &&
          getMaxEquippedRelics(4) === 3 &&
          WORLD_ORDER.every((w) => getRelicsForWorld(w).length === 4) &&
          typeof getRelicDefById === 'function' &&
          getRelicDropChance(10) === 0 &&
          getRelicDropChance(100) === 0.52,
        'saveSchema.ts & data.ts must define 13 Boss Relics (4 per world incl. universal), Keep Lv.4 2->3 equip slots, and post-Wave-20 drop chance scaling'
      );
      for (const relicId of ALL_RELIC_IDS) {
        softAssert(
          engineSrc.includes(relicId),
          `expeditionEngine.ts must implement runtime effect for ${relicId}`
        );
      }
      softAssert(
        engineSrc.includes('this.relicPityCounter >= 4') &&
          engineSrc.includes('PHOENIX REVIVE!') &&
          engineSrc.includes('onRelicFound') &&
          expHudSrc.includes('RELIC DISCOVERED!') &&
          castleHudSrc.includes("modal === 'museum'") &&
          castleHudSrc.includes('Open Royal Museum') &&
          /<GameIcon id="trophy" size=\{18\} \/>\s*Museum/.test(castleHudSrc) &&
          appSrc.includes('handleEquipRelic') &&
          appSrc.includes('handleUpgradeRelic'),
        'Royal Museum UI, pity counter, Boss Relic drop wiring, and Museum dock button must be implemented'
      );
      softAssert(
        /@media\s*\(\s*max-width:\s*520px\s*\)\s*\{[\s\S]*?\.castle-actions-dock\s*\{[^}]*flex-wrap:\s*nowrap/.test(cssSrc) &&
          /@media\s*\(\s*max-width:\s*520px\s*\)\s*\{[\s\S]*?\.castle-actions-dock \.btn\s*\{[^}]*min-height:\s*(?:4[0-9]|3[89])px/.test(
            cssSrc
          ),
        'styles.css must define @media (max-width: 520px) single-row .castle-actions-dock rules with >= 38px touch height'
      );

      const defaultSaveP4 = createDefaultSave();
      softAssert(
        ALL_FACTION_IDS.every((fid) => defaultSaveP4.factionMasteryLevels[fid] === 1) &&
          Object.keys(defaultSaveP4.ownedRelics).length === 0 &&
          defaultSaveP4.equippedRelics.length === 0 &&
          defaultSaveP4.relicPityCounter === 0,
        'createDefaultSave() must initialize Pass 4 mastery levels (1), relics ({}, []), and relicPityCounter (0)'
      );

      // 6. Hygiene: zero forbidden "Waa..." term across src/, scripts/, docs/, GEMINI.md
      const bannedWordRe = new RegExp('waa' + 'agh', 'i');
      const hygieneDirs = ['src', 'scripts', 'docs'];
      const hygieneHits = [];
      for (const dirName of hygieneDirs) {
        const files = await walkFiles(path.join(ROOT_DIR, dirName));
        for (const f of files) {
          if (!/\.(ts|tsx|js|mjs|jsx|css|md)$/.test(f)) continue;
          const text = await fs.readFile(f, 'utf8');
          if (bannedWordRe.test(text)) hygieneHits.push(path.relative(ROOT_DIR, f));
        }
      }
      const geminiText = await fs.readFile(path.join(ROOT_DIR, 'GEMINI.md'), 'utf8').catch(() => '');
      if (bannedWordRe.test(geminiText)) hygieneHits.push('GEMINI.md');
      softAssert(hygieneHits.length === 0, `src/, scripts/, docs/, GEMINI.md must contain 0 occurrences of forbidden Orc term, found in: ${hygieneHits.join(', ')}`);
    });

    // -------------------------------------------------------------------------
    // 18. Pass 5 Verification (40 Cards, 244 Sprites, 10 Prestige Sheets,
    //     Hall Lv.2 Discount, Hall Lv.4 Auto-Unlock, Telemetry & Zero Stat Buffs)
    // -------------------------------------------------------------------------
    await runSuite('18. Pass 5 Verification (40 Cards, 10 Prestige Sheets, Hall Lv.2/4 & Effective HP Telemetry)', async () => {
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');

      const {
        ALL_CARD_IDS,
        ALL_FACTION_IDS,
        PRESTIGE_CARD_BY_FACTION,
        createDefaultSave,
        parseAndMigrateSave,
      } = saveMod;
      const {
        CARD_DEFS,
        PRESTIGE_HALL_CARDS,
        FACTION_MASTERY_DEFS,
        getCardUpgradeCostWithDiscount,
      } = dataMod;
      const { SPRITE_KEYS, getBootCriticalKeys, getTier1WarmupKeys } = spritesMod;

      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');

      // 1. 40 cards & 257 sprites
      softAssert(ALL_CARD_IDS.length === 40, `ALL_CARD_IDS.length expected 40, got ${ALL_CARD_IDS.length}`);
      softAssert(Object.keys(CARD_DEFS).length === 40, `CARD_DEFS expected 40 entries, got ${Object.keys(CARD_DEFS).length}`);
      softAssert(SPRITE_KEYS.length === 257, `SPRITE_KEYS.length expected 257, got ${SPRITE_KEYS.length}`);
      softAssert(!engineSrc.includes('getFactionMasteryStatMult'), 'expeditionEngine.ts must completely remove getFactionMasteryStatMult');

      // 2. 10 Prestige .webp sprites: dimensions, frame alpha, 0 magenta, 0 VP8L, 0 in getBootCriticalKeys
      const prestigePrefixes = [
        'unit_arbalest',
        'elf_shadow_archer',
        'spartan_oracle',
        'orc_bombardier',
        'wiz_arcanist',
      ];
      const prestigeKeys = new Set();
      for (const prefix of prestigePrefixes) {
        const specs = [
          { key: `${prefix}_walk`, width: 768, height: 128, frames: 6 },
          { key: `${prefix}_attack`, width: 768, height: 192, frames: 4 },
        ];
        for (const spec of specs) {
          prestigeKeys.add(spec.key);
          softAssert(SPRITE_KEYS.includes(spec.key), `SPRITE_KEYS missing Prestige sprite ${spec.key}`);
          const filePath = path.join(ROOT_DIR, 'public/sprites', `${spec.key}.webp`);
          const buf = await fs.readFile(filePath).catch(() => null);
          if (!softAssert(Boolean(buf && buf.length > 0), `Missing or empty Prestige sprite ${spec.key}.webp`)) continue;
          softAssert(!buf.includes(Buffer.from('VP8L')), `${spec.key}.webp must not contain lossless VP8L chunk`);

          const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          softAssert(
            info.width === spec.width && info.height === spec.height,
            `${spec.key}.webp expected ${spec.width}x${spec.height}, got ${info.width}x${info.height}`
          );
          const frameW = Math.floor(info.width / spec.frames);
          const frameCounts = new Array(spec.frames).fill(0);
          let magentaCount = 0;
          for (let y = 0; y < info.height; y++) {
            for (let x = 0; x < info.width; x++) {
              const p = (y * info.width + x) * 4;
              const r = data[p];
              const g = data[p + 1];
              const b = data[p + 2];
              const a = data[p + 3];
              if (a > 20) frameCounts[Math.min(spec.frames - 1, Math.floor(x / frameW))]++;
              if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) magentaCount++;
            }
          }
          for (let f = 0; f < spec.frames; f++) {
            softAssert(frameCounts[f] >= 50, `${spec.key}.webp frame ${f} has too few opaque pixels (${frameCounts[f]})`);
          }
          softAssert(magentaCount === 0, `${spec.key}.webp contains ${magentaCount} magenta pixels`);
        }
      }

      const defaultBootKeys = getBootCriticalKeys(createDefaultSave());
      const leakedBootKeys = defaultBootKeys.filter((k) => prestigeKeys.has(k));
      softAssert(
        leakedBootKeys.length === 0,
        `getBootCriticalKeys(createDefaultSave()) must include 0 Prestige keys, found: ${leakedBootKeys.join(', ')}`
      );

      // 3. Hall Lv.2 -15% Coin discount helper
      const svLv1 = createDefaultSave();
      const svLv2 = createDefaultSave();
      svLv2.factionMasteryLevels.crownward = 2;
      svLv2.factionMasteryLevels.sylvan = 2;
      for (const [cid, lv] of [
        ['guard', 1],
        ['guard', 3],
        ['sun_knight', 2],
        ['elf_archer', 4],
      ]) {
        const base = CARD_DEFS[cid].upgradeCosts[lv - 1];
        const disc1 = getCardUpgradeCostWithDiscount(cid, lv, svLv1);
        const disc2 = getCardUpgradeCostWithDiscount(cid, lv, svLv2);
        softAssert(
          disc1 && disc1.coins === base.coins && disc1.gems === base.gems,
          `Hall Lv.1 cost for ${cid} lv${lv} must equal base (${base.coins}/${base.gems}), got ${JSON.stringify(disc1)}`
        );
        softAssert(
          disc2 && disc2.coins === Math.round(base.coins * 0.85) && disc2.gems === base.gems,
          `Hall Lv.2 cost for ${cid} lv${lv} expected -15% coins (${Math.round(base.coins * 0.85)}) & ${base.gems} gems, got ${JSON.stringify(disc2)}`
        );
      }

      // 4. PRESTIGE_HALL_CARDS Lv.4 auto-unlock + UI lock badge + App New Unlock modal
      for (const fid of ALL_FACTION_IDS) {
        const pCard = PRESTIGE_HALL_CARDS[fid];
        softAssert(
          Boolean(pCard && pCard === PRESTIGE_CARD_BY_FACTION[fid] && CARD_DEFS[pCard]?.requiresHallLevel === 4),
          `PRESTIGE_HALL_CARDS.${fid} must map to a requiresHallLevel: 4 card`
        );
        const mig = parseAndMigrateSave(
          JSON.stringify({
            unlockedFactions: ALL_FACTION_IDS,
            factionMasteryLevels: { [fid]: 4 },
          })
        );
        softAssert(
          mig.unlockedCards.includes(pCard),
          `parseAndMigrateSave must auto-unlock ${pCard} when ${fid} mastery >= 4`
        );
        softAssert(
          FACTION_MASTERY_DEFS[fid].levelDescriptions[3].includes(CARD_DEFS[pCard].name),
          `FACTION_MASTERY_DEFS.${fid}.levelDescriptions[3] must mention ${CARD_DEFS[pCard].name}`
        );
      }
      softAssert(
        castleHudSrc.includes('def.requiresHallLevel === 4') &&
          castleHudSrc.includes('Unlocks at {FACTION_MASTERY_DEFS[def.faction].hallName} Lv.4') &&
          appSrc.includes('setUnlockModalData') &&
          appSrc.includes('PRESTIGE_HALL_CARDS[factionId]') &&
          appSrc.includes("card.requiresHallLevel === 4 ? 'Prestige Card Unlocked'"),
        'CastleHUD.tsx & App.tsx must render Hall Lv.4 lock badge and trigger Prestige Card Unlocked celebration modal'
      );

      // 5. Armor % & Effective HP telemetry + sapper_duo Blast DMG
      softAssert(
        castleHudSrc.includes('armorPct') &&
          castleHudSrc.includes('effectiveHp') &&
          castleHudSrc.includes('effHpPerMana') &&
          castleHudSrc.includes('shop-armor-chip') &&
          castleHudSrc.includes("label: 'Armor'") &&
          castleHudSrc.includes("label: 'Eff. HP'") &&
          castleHudSrc.includes("isSapper ? 'Blast DMG'") &&
          castleHudSrc.includes("isSapper ? 'Blast'"),
        'CastleHUD.tsx must expose Armor %, Effective HP, effHpPerMana, .shop-armor-chip, and sapper_duo Blast DMG telemetry'
      );

      // 6. Hygiene: 0 forbidden Orc word & 0 ctx.filter
      const bannedWordRe = new RegExp('waa' + 'agh', 'i');
      const hygieneHits = [];
      for (const dirName of ['src', 'scripts', 'docs']) {
        const files = await walkFiles(path.join(ROOT_DIR, dirName));
        for (const f of files) {
          if (!/\.(ts|tsx|js|mjs|jsx|css|md)$/.test(f)) continue;
          const text = await fs.readFile(f, 'utf8');
          if (bannedWordRe.test(text)) hygieneHits.push(path.relative(ROOT_DIR, f));
        }
      }
      const gem = await fs.readFile(path.join(ROOT_DIR, 'GEMINI.md'), 'utf8').catch(() => '');
      if (bannedWordRe.test(gem)) hygieneHits.push('GEMINI.md');
      softAssert(hygieneHits.length === 0, `Pass 5 hygiene failed for forbidden Orc term: ${hygieneHits.join(', ')}`);

      const srcFiles = await walkFiles(path.join(ROOT_DIR, 'src'));
      const ctxFilterHits = [];
      for (const f of srcFiles) {
        if (!/\.(ts|tsx|js|jsx)$/.test(f)) continue;
        const text = await fs.readFile(f, 'utf8');
        const codeOnly = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
        if (/ctx\.filter\b/.test(codeOnly)) ctxFilterHits.push(path.relative(ROOT_DIR, f));
      }
      softAssert(ctxFilterHits.length === 0, `src/ must contain 0 ctx.filter usages, found: ${ctxFilterHits.join(', ')}`);
    });

    // -------------------------------------------------------------------------
    // 19. Pass 6A Verification (12 Stingers, 3D UI, Fortification Scale & Faction Keeps)
    // -------------------------------------------------------------------------
    await runSuite('19. Pass 6A Verification (12 Stingers, 3D UI, Fortification Scale & Faction Keeps)', async () => {
      const audioMod = await vite.ssrLoadModule('/src/game/audio.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const engineMod = await vite.ssrLoadModule('/src/game/expeditionEngine.ts');
      const animMod = await vite.ssrLoadModule('/src/game/animator.ts');
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');

      const { BOOT_CORE_SFX_KEYS, BUNDLED_SFX_FILES, soundEngine } = audioMod;
      const {
        CARD_DEFS,
        FACTION_BATTLE_KEEP_ANCHORS,
        getBattleKeepSpriteKey,
        generateLaneWave,
        getLockedLaneForWave,
      } = dataMod;
      const { getBattleKeepDrawBox, getCommanderAnchorPos } = engineMod;
      const { drawAnimatedAttackSprite } = animMod;
      const { SPRITE_KEYS } = spritesMod;

      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const studioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/AssetStudio.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
      const animSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/animator.ts'), 'utf8');

      // 1. 13 studio DSP stingers (Pass 6A+ consolidated, 3 retired files removed): existence, RIFF/WAVE 22050 Hz 16-bit mono PCM, peak ~0.84 (-1.5 dBFS)
      const newStingerKeys = [
        'fanfare_victory',
        'fanfare_defeat',
        'horn_wave',
        'horn_boss',
        'overtime_horn',
        'jingle_boon',
        'jingle_boon_rare',
        'jingle_boon_heroic',
        'jingle_upgrade',
        'chest_relic',
        'trade_coins',
        'mana_ready',
        'tower_collapse',
      ];
      for (const sk of newStingerKeys) {
        softAssert(BUNDLED_SFX_FILES[sk] === `./audio/sfx_${sk}.wav`, `BUNDLED_SFX_FILES missing ${sk}`);
        const wavPath = path.join(ROOT_DIR, 'public/audio', `sfx_${sk}.wav`);
        const buf = await fs.readFile(wavPath).catch(() => null);
        if (!softAssert(Boolean(buf && buf.length >= 44), `Missing or truncated WAV: sfx_${sk}.wav`)) continue;
        const riff = buf.toString('ascii', 0, 4);
        const wave = buf.toString('ascii', 8, 12);
        const audioFmt = buf.readUInt16LE(20);
        const channels = buf.readUInt16LE(22);
        const sampleRate = buf.readUInt32LE(24);
        const bitsPerSample = buf.readUInt16LE(34);
        const dataOffset = buf.indexOf(Buffer.from('data')) + 8;
        let peak = 0;
        for (let i = dataOffset; i + 1 < buf.length; i += 2) {
          const val = Math.abs(buf.readInt16LE(i)) / 32768;
          if (val > peak) peak = val;
        }
        softAssert(
          riff === 'RIFF' && wave === 'WAVE' && audioFmt === 1 && channels === 1 && sampleRate === 22050 && bitsPerSample === 16,
          `sfx_${sk}.wav format expected RIFF/WAVE PCM mono 22050Hz 16-bit, got ${riff}/${wave} fmt=${audioFmt} ch=${channels} sr=${sampleRate} bits=${bitsPerSample}`
        );
        softAssert(
          peak >= 0.78 && peak <= 0.9,
          `sfx_${sk}.wav peak expected ~0.84 (-1.5 dBFS, [0.78..0.90]), got ${peak.toFixed(4)}`
        );
      }

      // 2. BOOT_CORE_SFX_KEYS unchanged & 5 new SoundEngine methods
      softAssert(
        JSON.stringify(BOOT_CORE_SFX_KEYS) === JSON.stringify(['ui_click', 'ui_deny', 'scroll_open', 'jingle_upgrade']),
        `BOOT_CORE_SFX_KEYS must remain unchanged, got ${JSON.stringify(BOOT_CORE_SFX_KEYS)}`
      );
      for (const methodName of [
        'playRelicDrop',
        'playRelicUpgrade',
        'playTradeSuccess',
        'playMilestoneUnlock',
        'playAscendedAwaken',
      ]) {
        softAssert(typeof soundEngine[methodName] === 'function', `soundEngine.${methodName} must be a function`);
      }

      // 3. App.tsx & AssetStudio.tsx wiring
      for (const wired of ['playRelicDrop', 'playRelicUpgrade', 'playTradeSuccess', 'playMilestoneUnlock']) {
        softAssert(appSrc.includes(`soundEngine.${wired}(`), `App.tsx must call soundEngine.${wired}(...)`);
      }
      const audioCatalogKeys = new Set(soundEngine.getAudioDebugCatalog().map((e) => e.key));
      for (const sk of newStingerKeys) {
        softAssert(audioCatalogKeys.has(sk), `soundEngine.getAudioDebugCatalog() missing stinger '${sk}'`);
        if (!sk.startsWith('jingle_')) {
          softAssert(studioSrc.includes(`'${sk}'`), `AssetStudio.tsx must expose stinger key '${sk}'`);
        }
      }
      softAssert(
        studioSrc.includes("e.key.startsWith('jingle_')"),
        "AssetStudio.tsx must dynamically include e.key.startsWith('jingle_') in UI, Loot & Jingles"
      );
      for (const m of ['playRelicDrop', 'playRelicUpgrade', 'playTradeSuccess']) {
        softAssert(studioSrc.includes(`soundEngine.${m}(`), `AssetStudio.tsx must expose ${m}`);
      }
      softAssert(
        studioSrc.includes("Switch King / Queen") && studioSrc.includes("'villager_female'"),
        'AssetStudio.tsx must expose Switch King / Queen and female villager poke'
      );
      softAssert(
        studioSrc.includes('const drawW = 224') &&
          studioSrc.includes('battle_keep_sylvan') &&
          studioSrc.includes('battle_keep_solar') &&
          studioSrc.includes('battle_keep_orcs') &&
          studioSrc.includes('battle_keep_pyre'),
        'AssetStudio.tsx must preview 224px Battle Keeps including all 4 faction battle keeps'
      );

      // 4. styles.css: zero new backdrop-filter: blur(), 3D button lips + 2px landscape/compact overrides + reduced-motion sheen gates
      const blurMatches = cssSrc.match(/backdrop-filter\s*:\s*blur\(/g) ?? [];
      softAssert(
        blurMatches.length <= 9,
        `styles.css must add zero new backdrop-filter: blur() rules (expected <= 9, got ${blurMatches.length})`
      );
      const reducedMotionIdx = cssSrc.lastIndexOf('@media (prefers-reduced-motion: reduce)');
      const reducedMotionTail = reducedMotionIdx >= 0 ? cssSrc.slice(reducedMotionIdx) : '';
      softAssert(
        /--btn-lip:\s*3px;/.test(cssSrc) &&
          /\[data-layout='landscape-dock'\][\s\S]{0,120}--btn-lip:\s*2px;/.test(cssSrc) &&
          /\[data-layout='compact-square'\][\s\S]{0,120}--btn-lip:\s*2px;/.test(cssSrc) &&
          /@media\s*\(max-height:\s*540px\)[\s\S]{0,120}--btn-lip:\s*2px;/.test(cssSrc) &&
          cssSrc.includes('ctaSheenSweep') &&
          reducedMotionTail.includes('.castle-actions-dock .btn-primary:not(:disabled)::after') &&
          reducedMotionTail.includes('animation: none;'),
        'styles.css must define 3px --btn-lip, 2px landscape/compact/short overrides, and prefers-reduced-motion sheen gate'
      );

      // 5. Data / Animator / Engine Pass 6A contracts
      softAssert(CARD_DEFS.spartan_ballista.drawSize === 74, `spartan_ballista.drawSize expected 74, got ${CARD_DEFS.spartan_ballista.drawSize}`);
      softAssert(CARD_DEFS.sun_knight.drawSize === 60, `sun_knight.drawSize expected 60, got ${CARD_DEFS.sun_knight.drawSize}`);
      softAssert(CARD_DEFS.elf_stag.drawSize === 68, `elf_stag.drawSize expected 68, got ${CARD_DEFS.elf_stag.drawSize}`);
      softAssert(CARD_DEFS.spartan_chariot.drawSize === 74, `spartan_chariot.drawSize expected 74, got ${CARD_DEFS.spartan_chariot.drawSize}`);

      for (const fid of ['sylvan', 'solar', 'orcs', 'pyre']) {
        softAssert(
          Boolean(FACTION_BATTLE_KEEP_ANCHORS[fid]) &&
            getBattleKeepSpriteKey(3, fid) === `battle_keep_${fid}` &&
            SPRITE_KEYS.includes(`battle_keep_${fid}`),
          `Missing FACTION_BATTLE_KEEP_ANCHORS / getBattleKeepSpriteKey / SPRITE_KEYS entry for ${fid}`
        );
      }
      softAssert(getBattleKeepSpriteKey(3, 'crownward') === 'battle_keep_lv3', 'crownward Battle Keep must stay battle_keep_lv3');
      softAssert(typeof getBattleKeepDrawBox === 'function' && getBattleKeepDrawBox(1).drawW === 224, 'getBattleKeepDrawBox(1).drawW expected 224');
      softAssert(typeof getCommanderAnchorPos === 'function', 'getCommanderAnchorPos must be exported');
      softAssert(
        animSrc.includes("export type AttackAnimStyle = 'melee' | 'ranged' | 'siege' | 'caster' | 'recoil'") &&
          typeof drawAnimatedAttackSprite === 'function',
        'animator.ts must export AttackAnimStyle and drawAnimatedAttackSprite'
      );

      // Opposite-lane tower for w = 10..19
      for (const w of [10, 12, 15, 19]) {
        const wv = generateLaneWave('elven_greatwood', w);
        const bossCluster = wv.clusters.find((c) => c.enemyType === 'boss');
        const locked = getLockedLaneForWave('elven_greatwood', w);
        const expectedTower = locked !== null ? (locked === 0 ? 1 : 0) : bossCluster ? (bossCluster.lane === 0 ? 1 : 0) : wv.towerLanes[0];
        softAssert(
          wv.towerLanes.length === 1 && wv.towerLanes[0] === expectedTower,
          `generateLaneWave('elven_greatwood', ${w}) single tower expected [${expectedTower}], got ${JSON.stringify(wv.towerLanes)}`
        );
      }

      // 6. All new/regenerated sprites + all 48 icon_*.webp have 0 VP8L chunks and 0 strict/soft-pink magenta leaks
      const p6aSprites = [
        'tower_archer_lv2',
        'tower_archer_lv3',
        'spartan_ballista_walk',
        'spartan_ballista_attack',
        'unit_knight_walk',
        'unit_knight_attack',
        'battle_keep_sylvan',
        'battle_keep_solar',
        'battle_keep_orcs',
        'battle_keep_pyre',
      ];
      const iconKeys = SPRITE_KEYS.filter((k) => k.startsWith('icon_'));
      softAssert(iconKeys.length === 48, `Expected 48 icon_* keys in SPRITE_KEYS, got ${iconKeys.length}`);
      for (const sk of [...p6aSprites, ...iconKeys]) {
        const filePath = path.join(ROOT_DIR, 'public/sprites', `${sk}.webp`);
        const buf = await fs.readFile(filePath).catch(() => null);
        if (!softAssert(Boolean(buf && buf.length > 0), `Missing or empty sprite ${sk}.webp`)) continue;
        softAssert(!buf.includes(Buffer.from('VP8L')), `${sk}.webp must not contain VP8L lossless chunk`);
        const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        let strictMag = 0;
        let softPink = 0;
        for (let i = 0; i < info.width * info.height; i++) {
          const p = i * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const a = data[p + 3];
          if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) strictMag++;
          if (a > 10 && r > 90 && b > 90 && g < Math.min(r, b) - 18) softPink++;
        }
        softAssert(
          strictMag === 0 && softPink === 0,
          `${sk}.webp leaked magenta/soft-pink pixels (strict=${strictMag}, softPink=${softPink})`
        );
      }
    });

    // -------------------------------------------------------------------------
    // 20. Pass 6B Verification (Post-W20 Relics, 13th Relic, 5 Flagship Awakened Units & Aspects)
    // -------------------------------------------------------------------------
    await runSuite('20. Pass 6B Verification (Post-W20 Relics, Crown of Dawn, 5 Flagship Awakened Units & Aspects)', async () => {
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');

      const {
        ALL_RELIC_IDS,
        VALID_RELIC_IDS,
        AWAKENABLE_CARD_IDS: SAVE_AWAKENABLE_IDS,
        createDefaultSave,
        parseAndMigrateSave,
      } = saveMod;
      const {
        RELIC_DEFS,
        getRelicDefById,
        getRelicDropChance,
        getRelicsForWorld,
        WORLD_ORDER,
        CARD_DEFS,
        CARD_AWAKENING_COST,
        AWAKENABLE_CARD_IDS,
        isCardAwakened,
        canAwakenCard,
        getCardAspectChoice,
        getEffectiveCardDisplay,
      } = dataMod;
      const { SPRITE_KEYS, getBootCriticalKeys, getTier1WarmupKeys } = spritesMod;

      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const studioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/AssetStudio.tsx'), 'utf8');
      const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

      // 1. 13 Relics, Crown of Dawn (worldId: 'any'), unlockHint & exact drop curve
      softAssert(
        ALL_RELIC_IDS.length === 13 &&
          RELIC_DEFS.length === 13 &&
          VALID_RELIC_IDS.size === 13 &&
          ALL_RELIC_IDS.includes('relic_crown_of_dawn'),
        `Expected 13 Relics including relic_crown_of_dawn, got ${ALL_RELIC_IDS.length}/${RELIC_DEFS.length}`
      );
      const crownRelic = getRelicDefById('relic_crown_of_dawn');
      softAssert(
        Boolean(crownRelic && crownRelic.worldId === 'any' && crownRelic.rarity === 'epic' && crownRelic.icon === 'dawn_cross'),
        `relic_crown_of_dawn definition mismatch: ${JSON.stringify(crownRelic)}`
      );
      for (const w of WORLD_ORDER) {
        const wRelics = getRelicsForWorld(w);
        softAssert(
          wRelics.length === 4 && wRelics.some((r) => r.id === 'relic_crown_of_dawn'),
          `getRelicsForWorld('${w}') expected 4 relics including relic_crown_of_dawn, got ${wRelics.length}`
        );
      }
      for (const r of RELIC_DEFS) {
        softAssert(
          r.unlockHint.includes('(Wave 30+; higher odds at Wave 50+)'),
          `RELIC_DEFS.${r.id}.unlockHint missing "(Wave 30+; higher odds at Wave 50+)": "${r.unlockHint}"`
        );
      }
      const expectedDropCurve = [
        [10, 0],
        [20, 0],
        [30, 0.03],
        [40, 0.05],
        [50, 0.14],
        [60, 0.2],
        [70, 0.28],
        [80, 0.36],
        [90, 0.44],
        [100, 0.52],
      ];
      for (const [wave, expectedChance] of expectedDropCurve) {
        const actual = getRelicDropChance(wave);
        softAssert(
          Math.abs(actual - expectedChance) < 1e-9,
          `getRelicDropChance(${wave}) expected ${expectedChance}, got ${actual}`
        );
      }

      // 2. SaveDataV1 (awakenedCards, cardAspectChoice), CARD_AWAKENING_COST, 5 Flagships, helpers & boot gating
      const defSave = createDefaultSave();
      softAssert(
        Array.isArray(defSave.awakenedCards) &&
          defSave.awakenedCards.length === 0 &&
          defSave.cardAspectChoice &&
          typeof defSave.cardAspectChoice === 'object' &&
          Object.keys(defSave.cardAspectChoice).length === 0,
        'createDefaultSave() must initialize awakenedCards: [] and cardAspectChoice: {}'
      );
      softAssert(
        CARD_AWAKENING_COST.coins === 600 &&
          CARD_AWAKENING_COST.wood === 220 &&
          CARD_AWAKENING_COST.stone === 220 &&
          CARD_AWAKENING_COST.gems === 12,
        `CARD_AWAKENING_COST expected 600/220/220/12, got ${JSON.stringify(CARD_AWAKENING_COST)}`
      );

      const expectedFlagships = [
        { cardId: 'sun_knight', relic: 'relic_crown_of_dawn', prefix: 'asc_paladin', name: 'Dawnlight Paladin', a: 'Solar Cleave', b: 'Aegis Bastion' },
        { cardId: 'elf_archer', relic: 'relic_starleaf_quiver', prefix: 'asc_starleaf', name: 'Starleaf Ranger', a: 'Twin-Shot Volley', b: 'Piercing Starlance' },
        { cardId: 'spartan_captain', relic: 'relic_bronze_aegis', prefix: 'asc_strategos', name: 'Solar Strategos', a: 'Sunburst Spear', b: 'Phalanx Bulwark' },
        { cardId: 'orc_brute', relic: 'relic_iron_war_drum', prefix: 'asc_juggernaut', name: 'Ironjaw Juggernaut', a: 'Earthshaker Slam', b: 'Bloodfury War-Chief' },
        { cardId: 'wiz_pyro', relic: 'relic_phoenix_feather', prefix: 'asc_archmage', name: 'Archmage of the Pyre', a: 'Chain Inferno', b: 'Phoenix Nova' },
      ];
      softAssert(
        JSON.stringify(AWAKENABLE_CARD_IDS) === JSON.stringify(expectedFlagships.map((f) => f.cardId)) &&
          JSON.stringify(SAVE_AWAKENABLE_IDS) === JSON.stringify(expectedFlagships.map((f) => f.cardId)),
        `AWAKENABLE_CARD_IDS mismatch: ${JSON.stringify(AWAKENABLE_CARD_IDS)}`
      );
      for (const f of expectedFlagships) {
        const asc = CARD_DEFS[f.cardId]?.ascended;
        softAssert(
          Boolean(
            asc &&
              asc.name === f.name &&
              asc.pairedRelicId === f.relic &&
              asc.walkSpriteKey === `${f.prefix}_walk` &&
              asc.attackSpriteKey === `${f.prefix}_attack` &&
              asc.aspectA.id === 'A' &&
              asc.aspectA.name === f.a &&
              asc.aspectB.id === 'B' &&
              asc.aspectB.name === f.b
          ),
          `CARD_DEFS.${f.cardId}.ascended mismatch: ${JSON.stringify(asc)}`
        );
      }

      // Helper function contracts & getBootCriticalKeys gating of asc_*
      const svAwkTest = createDefaultSave();
      svAwkTest.unlockedCards.push('sun_knight', 'elf_archer');
      svAwkTest.cardLevels.sun_knight = 5;
      svAwkTest.cardLevels.elf_archer = 4;
      svAwkTest.ownedRelics = { relic_crown_of_dawn: 1, relic_starleaf_quiver: 1 };
      svAwkTest.resources = { coins: 600, wood: 220, stone: 220, gems: 12 };
      softAssert(
        canAwakenCard('sun_knight', svAwkTest).eligible === true &&
          canAwakenCard('elf_archer', svAwkTest).eligible === false &&
          canAwakenCard('guard', svAwkTest).eligible === false,
        'canAwakenCard gating mismatch (Lv.5 + paired relic + resources required)'
      );
      svAwkTest.awakenedCards = ['sun_knight'];
      svAwkTest.cardAspectChoice = { sun_knight: 'B' };
      softAssert(
        isCardAwakened('sun_knight', svAwkTest) === true &&
          isCardAwakened('elf_archer', svAwkTest) === false &&
          getCardAspectChoice('sun_knight', svAwkTest) === 'B' &&
          getCardAspectChoice('elf_archer', svAwkTest) === 'A',
        'isCardAwakened / getCardAspectChoice helper mismatch'
      );
      const effAwk = getEffectiveCardDisplay('sun_knight', svAwkTest);
      const effBase = getEffectiveCardDisplay('elf_archer', svAwkTest);
      softAssert(
        effAwk.isAwakened === true &&
          effAwk.name === 'Dawnlight Paladin' &&
          effAwk.walkSpriteKey === 'asc_paladin_walk' &&
          effAwk.attackSpriteKey === 'asc_paladin_attack' &&
          effAwk.aspect === 'B' &&
          effBase.isAwakened === false &&
          effBase.name === CARD_DEFS.elf_archer.name,
        'getEffectiveCardDisplay helper mismatch'
      );

      const defaultBootKeys = getBootCriticalKeys(createDefaultSave());
      softAssert(
        defaultBootKeys.every((k) => !k.startsWith('asc_')),
        `getBootCriticalKeys(createDefaultSave()) must exclude all asc_* sprites, found: ${defaultBootKeys.filter((k) => k.startsWith('asc_')).join(', ')}`
      );
      svAwkTest.equippedDeck = ['sun_knight', 'guard', 'squire_trio', 'royal_cleric', 'arrow_rain'];
      const awakenedBootKeys = new Set(getBootCriticalKeys(svAwkTest));
      softAssert(
        !awakenedBootKeys.has('asc_paladin_walk') && !awakenedBootKeys.has('asc_paladin_attack'),
        'getBootCriticalKeys(save) must remain Citadel-only and exclude asc_* sprites'
      );
      const awakenedTier1Keys = new Set(getTier1WarmupKeys(svAwkTest));
      softAssert(
        awakenedTier1Keys.has('asc_paladin_walk') &&
          awakenedTier1Keys.has('asc_paladin_attack') &&
          !awakenedTier1Keys.has('asc_starleaf_walk'),
        'getTier1WarmupKeys(save) must include asc_* sprites strictly for awakenedCards'
      );

      // 3. All 10 public/sprites/asc_*.webp: walk 768x128, attack 768x192, 0 VP8L, 0 strict/soft magenta leaks
      for (const f of expectedFlagships) {
        const specs = [
          { key: `${f.prefix}_walk`, width: 768, height: 128, frames: 6 },
          { key: `${f.prefix}_attack`, width: 768, height: 192, frames: 4 },
        ];
        for (const spec of specs) {
          softAssert(SPRITE_KEYS.includes(spec.key), `SPRITE_KEYS missing ${spec.key}`);
          const filePath = path.join(ROOT_DIR, 'public/sprites', `${spec.key}.webp`);
          const buf = await fs.readFile(filePath).catch(() => null);
          if (!softAssert(Boolean(buf && buf.length > 0), `Missing or empty sprite ${spec.key}.webp`)) continue;
          softAssert(!buf.includes(Buffer.from('VP8L')), `${spec.key}.webp must not contain VP8L lossless chunk`);
          const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          softAssert(
            info.width === spec.width && info.height === spec.height,
            `${spec.key}.webp expected ${spec.width}x${spec.height}, got ${info.width}x${info.height}`
          );
          const frameW = Math.floor(info.width / spec.frames);
          const frameCounts = new Array(spec.frames).fill(0);
          let strictMag = 0;
          let softPink = 0;
          for (let y = 0; y < info.height; y++) {
            for (let x = 0; x < info.width; x++) {
              const p = (y * info.width + x) * 4;
              const r = data[p];
              const g = data[p + 1];
              const b = data[p + 2];
              const a = data[p + 3];
              if (a > 20) frameCounts[Math.min(spec.frames - 1, Math.floor(x / frameW))]++;
              if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) strictMag++;
              if (a > 10 && r > 90 && b > 90 && g < Math.min(r, b) - 18) softPink++;
            }
          }
          for (let fr = 0; fr < spec.frames; fr++) {
            softAssert(frameCounts[fr] >= 50, `${spec.key}.webp frame ${fr} opaque pixels (${frameCounts[fr]}) < 50`);
          }
          softAssert(
            strictMag === 0 && softPink === 0,
            `${spec.key}.webp leaked magenta/soft-pink pixels (strict=${strictMag}, softPink=${softPink})`
          );
        }
      }

      // 4. UI / App / AssetStudio / CSS wiring & zero new backdrop-filter: blur()
      softAssert(
        appSrc.includes('handleAwakenCard') &&
          appSrc.includes('handleSwitchCardAspect') &&
          appSrc.includes('onAwakenCard={handleAwakenCard}') &&
          appSrc.includes('onSwitchCardAspect={handleSwitchCardAspect}') &&
          appSrc.includes('soundEngine.playAscendedAwaken()'),
        'App.tsx must wire handleAwakenCard, handleSwitchCardAspect, and playAscendedAwaken()'
      );
      softAssert(
        castleHudSrc.includes('museum-catalyst-badge') &&
          castleHudSrc.includes('card-awakening-panel') &&
          castleHudSrc.includes('aspect-switcher-row') &&
          castleHudSrc.includes('is-awakened') &&
          castleHudSrc.includes('Universal Relics (All Worlds)') &&
          castleHudSrc.includes('onAwakenCard') &&
          castleHudSrc.includes('onSwitchCardAspect'),
        'CastleHUD.tsx must render .museum-catalyst-badge, .card-awakening-panel, .aspect-switcher-row, Universal Relics group, and .is-awakened frames'
      );
      softAssert(
        expHudSrc.includes('nextAwakened') &&
          expHudSrc.includes('isAwakened') &&
          expHudSrc.includes('is-awakened') &&
          expHudSrc.includes('awakened={nextAwakened}') &&
          expHudSrc.includes('awakened={isAwakened}'),
        'ExpeditionHUD.tsx must propagate awakened state and .is-awakened frames across hand and NEXT queue'
      );
      for (const ascId of ['asc_paladin', 'asc_starleaf', 'asc_strategos', 'asc_juggernaut', 'asc_archmage']) {
        softAssert(studioSrc.includes(ascId), `AssetStudio.tsx Units tab missing ${ascId}`);
      }
      softAssert(
        cssSrc.includes('.museum-catalyst-badge') &&
          cssSrc.includes('.card-awakening-panel') &&
          cssSrc.includes('.aspect-switcher-row') &&
          cssSrc.includes('.shop-card.is-awakened') &&
          cssSrc.includes('.mini-deck-slot.is-awakened') &&
          cssSrc.includes('.battle-card.is-awakened') &&
          cssSrc.includes('.card-detail-popup.is-awakened'),
        'styles.css must define .museum-catalyst-badge, .card-awakening-panel, .aspect-switcher-row, and .is-awakened rules'
      );
      const blurMatches = cssSrc.match(/backdrop-filter\s*:\s*blur\(/g) ?? [];
      softAssert(
        blurMatches.length <= 9,
        `styles.css must add zero new backdrop-filter: blur() rules (expected <= 9, got ${blurMatches.length})`
      );

      // Parse migration edge cases
      const migBad = parseAndMigrateSave(
        JSON.stringify({
          unlockedCards: ['sun_knight', 'guard'],
          awakenedCards: ['sun_knight', 'sun_knight', 'elf_archer', 'guard', 'bogus'],
          cardAspectChoice: { sun_knight: 'B', elf_archer: 'C', bogus: 'A' },
        })
      );
      softAssert(
        JSON.stringify(migBad.awakenedCards) === JSON.stringify(['sun_knight']) &&
          migBad.cardAspectChoice.sun_knight === 'B' &&
          migBad.cardAspectChoice.elf_archer === undefined &&
          migBad.cardAspectChoice.bogus === undefined,
        `parseAndMigrateSave awakenedCards/cardAspectChoice sanitization mismatch: ${JSON.stringify({ awakenedCards: migBad.awakenedCards, cardAspectChoice: migBad.cardAspectChoice })}`
      );
    });

    // -------------------------------------------------------------------------
    // 21. Pass 8 Verification (13 Sprites, 9 Keep Attacks, Faction Turrets,
    //     Unified Commanders Modal & Track 3 Boot/Code-Splitting)
    // -------------------------------------------------------------------------
    await runSuite('21. Pass 8 Verification (13 Sprites, 9 Keep Attacks, Faction Turrets, Unified Commanders & Boot Split)', async () => {
      const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
      const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
      const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');
      const audioMod = await vite.ssrLoadModule('/src/game/audio.ts');
      const monarchRenMod = await vite.ssrLoadModule('/src/game/monarchRenderer.ts');

      const { ALL_COMMANDER_IDS, createDefaultSave } = saveMod;
      const { COMMANDER_DEFS, ROYAL_KITS, CASTLE_BUILDINGS } = dataMod;
      const {
        SPRITE_KEYS,
        FACTION_TURRET_SPRITE_KEYS,
        getBootCriticalKeys,
        getBootCanvasKeys,
        getBootDomKeys,
        getTier1WarmupKeys,
      } = spritesMod;
      const { BOOT_CORE_SFX_KEYS } = audioMod;

      const htmlSrc = await fs.readFile(path.join(ROOT_DIR, 'index.html'), 'utf8');
      const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
      const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
      const portraitsSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/Portraits.tsx'), 'utf8');
      const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
      const prewarmSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/arenaPrewarm.ts'), 'utf8');
      const studioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/AssetStudio.tsx'), 'utf8');

      // 1. 13 New Sprites (9 cmd_*_ready + 4 tower_turret_*)
      softAssert(SPRITE_KEYS.length === 257, `SPRITE_KEYS.length expected 257, got ${SPRITE_KEYS.length}`);
      const newSpriteKeys = [
        ...ALL_COMMANDER_IDS.filter((id) => id !== 'monarch').map((id) => `cmd_${id}_ready`),
        'tower_turret_sylvan',
        'tower_turret_solar',
        'tower_turret_orcs',
        'tower_turret_pyre',
      ];
      for (const sk of newSpriteKeys) {
        softAssert(SPRITE_KEYS.includes(sk), `SPRITE_KEYS missing ${sk}`);
        const pubPath = path.join(ROOT_DIR, 'public/sprites', `${sk}.webp`);
        const arcPath = path.join(ROOT_DIR, 'asset-archive/sprites', `${sk}.webp`);
        const pubBuf = await fs.readFile(pubPath).catch(() => null);
        const arcBuf = await fs.readFile(arcPath).catch(() => null);
        if (!softAssert(Boolean(pubBuf && pubBuf.length > 0), `Missing public/sprites/${sk}.webp`)) continue;
        softAssert(Boolean(arcBuf && arcBuf.length > 0), `Missing asset-archive/sprites/${sk}.webp`);
        softAssert(!pubBuf.includes(Buffer.from('VP8L')), `${sk}.webp must not contain VP8L lossless chunk`);
        const { data, info } = await sharp(pubBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        softAssert(info.width === 256 && info.height === 256, `${sk}.webp expected 256x256, got ${info.width}x${info.height}`);
        let strictMag = 0;
        let softPink = 0;
        let lowerOpaque = 0;
        const lowerStart = Math.floor(info.height * 0.72);
        for (let y = 0; y < info.height; y++) {
          for (let x = 0; x < info.width; x++) {
            const p = (y * info.width + x) * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const a = data[p + 3];
            if (a > 20 && y >= lowerStart) lowerOpaque++;
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) strictMag++;
            if (a > 10 && (a < 235 || r > 130) && r > 90 && b > 90 && g < Math.min(r, b) - 18) softPink++;
          }
        }
        softAssert(lowerOpaque >= 40, `${sk}.webp lower 28% opaque count too low (${lowerOpaque})`);
        softAssert(strictMag === 0 && softPink === 0, `${sk}.webp leaked magenta/pink (strict=${strictMag}, softPink=${softPink})`);
      }

      // 2. 9 Signature Keep Attacks, Retired ROYAL_KITS Dead Fields & Faction Turrets
      softAssert(
        COMMANDER_DEFS.monarch.readySpriteKey === undefined && COMMANDER_DEFS.monarch.keepAttack === undefined,
        'COMMANDER_DEFS.monarch must omit readySpriteKey and keepAttack'
      );
      for (const cid of ALL_COMMANDER_IDS.filter((id) => id !== 'monarch')) {
        const cdef = COMMANDER_DEFS[cid];
        softAssert(
          cdef.readySpriteKey === `cmd_${cid}_ready` && Boolean(cdef.keepAttack),
          `COMMANDER_DEFS.${cid} must define readySpriteKey and keepAttack`
        );
      }
      for (const [kid, kdef] of Object.entries(ROYAL_KITS)) {
        softAssert(
          !('hpBonus' in kdef) && !('moveSpeed' in kdef) && !('attackRange' in kdef),
          `ROYAL_KITS.${kid} must not define retired hpBonus/moveSpeed/attackRange`
        );
      }
      softAssert(
        CASTLE_BUILDINGS.forge.shortRole === 'Commander Damage & Royal Weapons' &&
          typeof monarchRenMod.drawReadyCommanderSprite === 'function',
        'Royal Forge shortRole & drawReadyCommanderSprite export mismatch'
      );
      softAssert(
        engineSrc.includes('FACTION_TURRET_SPRITE_KEYS[cmdFaction]') &&
          engineSrc.includes('drawReadyCommanderSprite(ctx, readySprite') &&
          engineSrc.includes("style === 'axe'"),
        'expeditionEngine.ts must render faction turrets, Commander standing sprites, and axe projectiles'
      );

      // 3. Retired Armory + Unified Commanders Modal + Arcane Blessings
      softAssert(
        !castleHudSrc.includes('heroesSubView') &&
          !castleHudSrc.includes('armoryInfo') &&
          castleHudSrc.includes('CommanderSpotlightPreview') &&
          castleHudSrc.includes('hero-weapon-selector') &&
          castleHudSrc.includes('commanders-blessings-section') &&
          castleHudSrc.includes('Manage Arcane Blessings') &&
          studioSrc.includes('drawReadyCommanderSprite') &&
          studioSrc.includes('FACTION_TURRET_SPRITE_KEYS'),
        'CastleHUD.tsx & AssetStudio.tsx Pass 8 UI/Preview wiring mismatch'
      );

      // 4. Track 3 Boot Speedup & Code-Splitting
      const preIdx = htmlSrc.indexOf('https://www.youtube.com');
      const sdkIdx = htmlSrc.indexOf('https://www.youtube.com/game_api/v1');
      softAssert(
        preIdx > 0 && sdkIdx > preIdx && htmlSrc.includes('rel="preconnect"'),
        'index.html must include preconnect to https://www.youtube.com before YT Playables SDK script'
      );
      const defSave = createDefaultSave();
      const bootKeys = getBootCriticalKeys(defSave);
      softAssert(
        bootKeys.length >= 24 &&
          bootKeys.length <= 28 &&
          getBootCanvasKeys(defSave).length + getBootDomKeys(defSave).length >= bootKeys.length &&
          getTier1WarmupKeys(defSave).includes('bg_elven_greatwood') &&
          BOOT_CORE_SFX_KEYS.length === 4,
        `Track 3 boot budget mismatch: boot=${bootKeys.length}, sfx=${BOOT_CORE_SFX_KEYS.length}`
      );
      const staticEngineImportRe = /^\s*import\s+(?!type\b)[^;]*expeditionEngine/m;
      softAssert(
        !staticEngineImportRe.test(appSrc) &&
          !staticEngineImportRe.test(expHudSrc) &&
          appSrc.includes("import('./game/expeditionEngine')") &&
          appSrc.includes("import('./ui/ExpeditionHUD')") &&
          portraitsSrc.includes('export const CardPortrait') &&
          prewarmSrc.includes('export function collectArenaOutlineSpecs'),
        'Track 3 code-splitting extraction & import-type guard failed'
      );
      const distAssets = await fs.readdir(path.join(ROOT_DIR, 'dist/assets')).catch(() => []);
      if (softAssert(distAssets.length > 0, 'dist/assets/ must exist after npm run build')) {
        const entryJs = distAssets.find((f) => /^index-.*\.js$/.test(f));
        const engineChunk = distAssets.find((f) => /^expeditionEngine-.*\.js$/.test(f));
        const hudChunk = distAssets.find((f) => /^ExpeditionHUD-.*\.js$/.test(f));
        const studioChunk = distAssets.find((f) => /AssetStudio/i.test(f));
        softAssert(Boolean(entryJs && engineChunk && hudChunk), `Missing split chunks in dist/assets/: ${JSON.stringify(distAssets)}`);
        softAssert(!studioChunk, `AssetStudio chunk leaked into dist/assets/: ${studioChunk}`);
        if (entryJs) {
          const stat = await fs.stat(path.join(ROOT_DIR, 'dist/assets', entryJs));
          softAssert(stat.size < 780_000, `Entry JS (${stat.size} bytes) must be significantly smaller than 904,509-byte baseline`);
        }
      }
    });
  } finally {
    await vite.close();
  }

  console.log('\n========================================');
  console.log(`Assertions: ${totalAssertions - failedAssertions}/${totalAssertions} passed`);
  if (failedAssertions > 0) {
    console.error(`Failures (${failedAssertions}):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('ALL CROWNWARD UPDATE CHECKS PASSED');
  }
}

main().catch((err) => {
  console.error('Fatal verification error:', err);
  process.exit(1);
});
