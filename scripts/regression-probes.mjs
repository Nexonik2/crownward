#!/usr/bin/env node
import process from 'node:process';
import { createProbeContext } from './probes/harness.mjs';
import { runCoreCombatProbes } from './probes/01-core-combat.mjs';
import { runHudAudioMobileProbes } from './probes/02-hud-audio-mobile.mjs';
import { runMechanicsUxProbes } from './probes/03-mechanics-and-ux.mjs';
import { runBalancePass1Pass2Probes } from './probes/04-balance-pass1-pass2.mjs';
import { runPass3Pass4SystemsProbes } from './probes/05-pass3-pass4-systems.mjs';
import { runPass5Pass6AscendedProbes } from './probes/06-pass5-pass6-ascended.mjs';
import { runPass8Probes } from './probes/07-pass8.mjs';
import { runPass9Probes } from './probes/08-pass9.mjs';

const MODULES = [
  { id: '01-core-combat', run: runCoreCombatProbes },
  { id: '02-hud-audio-mobile', run: runHudAudioMobileProbes },
  { id: '03-mechanics-and-ux', run: runMechanicsUxProbes },
  { id: '04-balance-pass1-pass2', run: runBalancePass1Pass2Probes },
  { id: '05-pass3-pass4-systems', run: runPass3Pass4SystemsProbes },
  { id: '06-pass5-pass6-ascended', run: runPass5Pass6AscendedProbes },
  { id: '07-pass8', run: runPass8Probes },
  { id: '08-pass9', run: runPass9Probes },
];

const ONLY_FILTER = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length)?.toLowerCase();

async function main() {
  const selected = ONLY_FILTER
    ? MODULES.filter((m) => m.id.toLowerCase().includes(ONLY_FILTER))
    : MODULES;

  if (selected.length === 0) {
    console.error(`No probe module matches --only=${ONLY_FILTER}. Available: ${MODULES.map((m) => m.id).join(', ')}`);
    process.exitCode = 1;
    return;
  }

  if (ONLY_FILTER) {
    console.log(`Running filtered probe modules (--only=${ONLY_FILTER}): ${selected.map((m) => m.id).join(', ')}`);
  }

  const ctx = await createProbeContext();
  try {
    for (const mod of selected) {
      await mod.run(ctx);
    }
  } finally {
    await ctx.close();
  }

  const { totalChecks, failedChecks, failures } = ctx.getSummary();
  console.log('\n========================================');
  console.log(`Regression Probes: ${totalChecks - failedChecks}/${totalChecks} passed`);
  if (failedChecks > 0) {
    console.error(`Failed (${failedChecks}):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('ALL GATE 2 REGRESSION PROBES PASSED');
  }
}

main().catch((err) => {
  console.error('Fatal regression probe error:', err);
  process.exit(1);
});
