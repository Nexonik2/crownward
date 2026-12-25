# Crownward Post-Cooldown Art & Audio Backlog

All **48/48 unit spritesheets**, **6/6 spell icons**, **10/10 commander portraits**, **4/4 faction enemy gates**, **4/4 wireframe-guided arena backgrounds**, **5/5 deployable faction buildings**, and **6×5 castle hub buildings** are now live in `public/sprites/`! Only the optional drop-in `.mp3` audio pack remains.

---

## 1. High-Priority Visuals (12 Images)

### A. Remaining 4 Commander Bust Portraits (`1:1`, resize to `256×256` `.webp`)
Drop raw outputs into `raw-spritesheets/static/` and run `node scripts/process-static-assets.mjs`:
- [x] `cmd_leos.jpg` → **Strategos Leos** (Spartans): Corinthian bronze helm, brick-crimson transverse plume, golden-bronze backdrop.
- [x] `cmd_solon.jpg` → **Arch-Smith Solon** (Spartans): Brass sun-goggles on brow, braided beard, glowing sun-gear emblem, bronze-forge backdrop.
- [x] `cmd_ignis.jpg` → **Archmage Ignis** (Wizards): Charcoal-indigo hooded robe, copper runes, amber eyes, warm orange comic flames (NO magenta/pink/purple).
- [x] `cmd_vex.jpg` → **Chronomancer Vex** (Wizards): Dark navy-and-brass collar, brass astrolabe monocle, floating golden hourglass runes (NO magenta/pink/purple).

*(Already pre-wired via `portraitSpriteKey` in `src/game/data.ts` — just add the 4 keys to `SPRITE_KEYS` in `src/game/sprites.ts`.)*

### B. 4 Faction Enemy Gates (`16:9`, pure `#FF00FF` background, chroma-keyed to `640px` wide `.webp`)
Drop raw outputs into `raw-spritesheets/static/` and run `node scripts/process-static-assets.mjs`:
- [x] `gate_orcs.jpg` → **Orc War-Palisade Gate** (`sunken_mint`): Spiked timber-and-iron wall, 2 dark arched portals, crimson/orange flags (no skulls/gore).
- [x] `gate_sylvan.jpg` → **Elven Greatroot Gate** (`timber_camp`): Giant living tree-root arch wall, emerald vines, golden leaf-lanterns, 2 hollow-wood portals.
- [x] `gate_solar.jpg` → **Spartan Sun-Citadel Gate** (`granite_quarry`): Ivory marble & burnished bronze battlements, brick-crimson banners, sun-disk reliefs.
- [x] `gate_pyre.jpg` → **Wizard Ember-Spire Gate** (`crystal_spire`): Dark basalt & brass clockwork wall, glowing amber-orange furnace runes (NO magenta/pink/purple).

*(Already pre-wired via `enemyGateSpriteKey` in `src/game/data.ts`.)*

### C. 4 Wireframe-Guided World Arena Backgrounds (`840×1340` `.webp`)
Run `node scripts/render-arena-wireframes.mjs` first to generate exact geometry guides in `raw-spritesheets/wireframes/`.
Pass each wireframe PNG as the structural reference to Nano Banana with instructions:
*"Soft muted pastel-storybook 2D top-down fantasy arena matching the EXACT bridge widths, road positions, river band, and footprint boxes of this wireframe. NO heavy dark outlines on grass/dirt so bold-outlined units pop on top. NO text, NO labels, NO units, NO gates/keeps."*

- [x] `bg_timber_camp.webp` (ref: `raw-spritesheets/wireframes/wireframe_timber_camp.png`)
- [x] `bg_granite_quarry.webp` (ref: `raw-spritesheets/wireframes/wireframe_granite_quarry.png`)
- [x] `bg_sunken_mint.webp` (ref: `raw-spritesheets/wireframes/wireframe_sunken_mint.png`)
- [x] `bg_crystal_spire.webp` (ref: `raw-spritesheets/wireframes/wireframe_crystal_spire.png`)

*(Already pre-wired via `layout.bgSpriteKey` in `src/game/data.ts`.)*

---

## 2. Optional Bespoke Building Cards (5 Images)
All 5 deployable Faction Buildings currently use crisp fallback sprites (`castle_spire_lv3`, `tower_barracks_lv3`, `tower_archer_lv3`, `tower_bombard_lv3`, `obj_crystal_spire`):
- [x] `bldg_human_shrine` — Sanctuary Shrine (marble & gold healing chapel)
- [x] `bldg_orc_hut` — Goblin War-Hut (spiked timber hut with orange roof tarp)
- [x] `bldg_elf_watchtower` — Starleaf Watchtower (treehouse sniper spire with emerald leaves)
- [x] `bldg_spartan_turret` — Sunfire Turret (bronze pedestal turret with radiant sun mirror)
- [x] `bldg_wiz_manawell` — Arcane Mana Well (brass astrolabe fountain glowing sky-cyan & amber)

---

## 3. Drop-In Audio Pack (`public/audio/*.mp3`, 96–128 kbps)
`src/game/audio.ts` already supports seamless drop-in `.mp3` replacement with zero code changes! Preview all tracks & cues inside `/studio` → **Audio**.

- **Music Loops (6):** `music_castle.mp3`, `music_crownward.mp3`, `music_orcs.mp3`, `music_sylvan.mp3`, `music_solar.mp3`, `music_pyre.mp3`
- **SFX One-Shots (15):** `sfx_deploy_crownward.mp3`, `sfx_deploy_orcs.mp3`, `sfx_deploy_sylvan.mp3`, `sfx_deploy_solar.mp3`, `sfx_deploy_pyre.mp3`, `sfx_deploy_building.mp3`, `sfx_deploy_spell.mp3`, `sfx_crit.mp3`, `sfx_heal.mp3`, `sfx_shield_break.mp3`, `sfx_heavy_slam.mp3`, `sfx_fireball.mp3`, `sfx_cache_mana.mp3`, `sfx_cache_crate.mp3`, `sfx_cache_drum.mp3`

Recommended free sources: **Kenney.nl CC0** (*RPG Audio*, *Impact Sounds*, *UI Audio*) + AI-generated seamless instrumental faction loops (**Gemini Lyria** / commercial Suno/Udio tier). Keep total audio under `~5–6 MiB` so the YT Playables package stays around `~8–9 MiB / 250 MiB`.
