# Crownward Audio Licenses & Provenance

All bundled sound effects in `public/audio/` (aside from the two Project Asset Gemini TTS villager greetings) are original assets dedicated to the public domain under **Creative Commons CC0 1.0 Universal** (`https://creativecommons.org/publicdomain/zero/1.0/`), allowing free commercial and non-commercial use, modification, and redistribution without mandatory attribution.

All **68 `.wav` files** in `public/audio/` are standardized to **22,050 Hz, mono, 16-bit PCM** (RIFF/WAVE, DC-removed, silence-trimmed with `4 ms` padding, click-free fade-in/fade-out, and peak-normalized to `-1.5 dBFS` / `0.84` for all Track 2–4 procedural DSP assets) so `AudioContext.decodeAudioData()` works reliably across desktop browsers and iOS Safari / WKWebView (YouTube Playables) within a compact **`~1.4 MiB`** `.wav` footprint (`68` `.wav` files, plus `~11.23 MiB` across `5` `.mp3` music tracks / `6` `BUNDLED_MUSIC_FILES` catalog entries).

---

## Procedural DSP & Synthesis Generators (Project Original)

All 51 Track 2–4 `.wav` files are synthesized offline through `scripts/audio-dsp-lib.mjs` (replacing earlier third-party placeholder packs) alongside the **17 locked `.wav` files** (13 approved stingers + 4 critters/villagers) and **5 `lyria-4` `.mp3` music loops**.

| Generator / Origin | Count | License | Scope & Notes |
|---|---|---|---|
| **`scripts/audio-dsp-lib.mjs`** | Shared DSP Core | CC0 1.0 (Project Original) | Biquad/1-pole filters, modal synthesis, Karplus-Strong plucked strings, filtered noise, crackle bursts, room/hall reverb, soft saturation, `-1.5 dBFS` normalization, and strict WAV header/peak validation (`22,050 Hz mono 16-bit PCM`). |
| **`scripts/build-spell-sfx.mjs`** | 12 `.wav` files | CC0 1.0 (Project Original) | Track 2: 5 replaced spell effects, 1 refined non-melodic arcane attack (`sfx_attack_arcane.wav`), and 6 new impact-synced spell trajectory/burst effects (`--only` filter supported). |
| **`scripts/build-combat-sfx.mjs`** | 20 `.wav` files | CC0 1.0 (Project Original) | Track 3: 8 weapon attack swings/releases and 12 on-hit material/shield/slam impacts (`--only` filter supported). |
| **`scripts/build-world-sfx.mjs`** | 19 `.wav` files | CC0 1.0 (Project Original) | Track 4: 9 faction/building deploys & card summons, 4 E-rated cartoon slapstick KOs, 3 arena cache breaks, and 3 compact (`5–9 KiB`) core UI taps (`--only` filter supported). |
| **`scripts/build-reward-stingers.mjs`** | 13 `.wav` files (Locked) | CC0 1.0 (Project Original) | Track 1 (SHA-256 locked, untouched): approved victory/defeat fanfares, wave/boss/overtime horns, boon/upgrade jingles, relic chest, trade coins, mana ready, and tower collapse. |
| **`OfflineAudioContext` Glottal-Formant Synth** | 2 `.wav` files (Locked) | CC0 1.0 (Project Original) | SHA-256 locked, untouched: `sfx_sheep_baa.wav` and `sfx_chicken_cluck.wav`. |
| **Google Gemini TTS (`gemini-3.8-flash-tts`)** | 2 `.wav` files (Locked) | Project Asset | SHA-256 locked, untouched: `sfx_villager_poke.wav` (`Puck`) and `sfx_villager_poke_f.wav` (`Achernar`), trimmed/normalized to `22,050 Hz mono 16-bit PCM`. |

---

## Bundled File Mapping (`public/audio/` — 68 `.wav` Files)

| Bundled File | `SfxSampleKey` | Category | Source Generator / Origin | Role & Sound Design | Format | License |
|---|---|---|---|---|---|---|
| `public/audio/sfx_hit.wav` | `hit` | Impact / Get-Hit | `scripts/build-combat-sfx.mjs` (Track 3) | Light punchy slapstick thud | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_heavy.wav` | `hit_heavy` | Impact / Get-Hit | `scripts/build-combat-sfx.mjs` (Track 3) | Heavy meaty impact thump | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_slash.wav` | `hit_slash` | Impact (Blade) | `scripts/build-combat-sfx.mjs` (Track 3) | Crisp steel-on-target slice transient | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_pierce.wav` | `hit_pierce` | Impact (Arrow / Spear) | `scripts/build-combat-sfx.mjs` (Track 3) | Snappy arrow/spear stick thwack | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_blunt.wav` | `hit_blunt` | Impact (Blunt / Crush) | `scripts/build-combat-sfx.mjs` (Track 3) | Dense crushing mallet thud | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_fire.wav` | `hit_fire` | Impact (Fire / Ignite) | `scripts/build-combat-sfx.mjs` (Track 3) | Searing flame pop + short ember crackle | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_arcane.wav` | `hit_arcane` | Impact (Arcane / Frost) | `scripts/build-combat-sfx.mjs` (Track 3) | Glassy crystalline arcane/frost impact | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_armor.wav` | `hit_armor` | Impact (Armor / Block) | `scripts/build-combat-sfx.mjs` (Track 3) | Short resonant steel plate clang (`<= 0.34s`, dry/short-room decay) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_stone.wav` | `hit_stone` | Impact (Masonry) | `scripts/build-combat-sfx.mjs` (Track 3) | Tight masonry rock crunch/knock (`<= 0.34s`, dry/short-room decay) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_hit_wood.wav` | `hit_wood` | Impact (Timber) | `scripts/build-combat-sfx.mjs` (Track 3) | Tight oak plank knock/splinter (`<= 0.34s`, dry/short-room decay) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_shield_break.wav` | `shield_break` | Impact / Shield | `scripts/build-combat-sfx.mjs` (Track 3) | Resonant shattered dome/glassy-metal burst | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_heavy_slam.wav` | `heavy_slam` | Impact / Slam | `scripts/build-combat-sfx.mjs` (Track 3) | Tight sub-thump shockwave slam (`<= 0.34s`, dry/short-room decay) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_sword.wav` | `attack_sword` | Attack | `scripts/build-combat-sfx.mjs` (Track 3) | Crisp steel blade swish | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_heavy_slash.wav` | `attack_heavy_slash` | Attack (Heavy Melee) | `scripts/build-combat-sfx.mjs` (Track 3) | Deep weighty greatsword cleave swish | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_spear.wav` | `attack_spear` | Attack (Thrust / Jab) | `scripts/build-combat-sfx.mjs` (Track 3) | Sharp aerodynamic shaft thrust (clean at `1.06x` spear & `1.24x` javelin) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_blunt.wav` | `attack_blunt` | Attack (Blunt Swing) | `scripts/build-combat-sfx.mjs` (Track 3) | Heavy woody/iron club whoosh (`<= 0.34s`, clean at `0.64x` Orc upgrade) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_arrow.wav` | `attack_arrow` | Attack | `scripts/build-combat-sfx.mjs` (Track 3) | Karplus-Strong bowstring twang + arrow fletching zip | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_crossbow.wav` | `attack_crossbow` | Attack (Bolt Snap) | `scripts/build-combat-sfx.mjs` (Track 3) | Mechanical latch snap + taut bolt release | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_fire.wav` | `attack_fire` | Attack (Fire Cast) | `scripts/build-combat-sfx.mjs` (Track 3) | Whooshing flame bolt ignition + crackle | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_arcane.wav` | `attack_arcane` | Attack (Arcane Cast) | `scripts/build-spell-sfx.mjs` (Track 2, refined) | Non-melodic swirling arcane energy + crystalline spark (zero celesta arpeggio notes) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_attack_bombard.wav` | `attack_bombard` | Attack (Siege) | `scripts/build-combat-sfx.mjs` (Track 3) | Cartoon siege cannon/boulder thoomp | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_spell.wav` | `deploy_spell` | Spell | `scripts/build-spell-sfx.mjs` (Track 2, replaced) | Clean parchment-to-spark arcane release swoosh | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_frost.wav` | `frost` | Spell (Frost Nova) | `scripts/build-spell-sfx.mjs` (Track 2, replaced) | Crystalline frost shatter + icy high-frequency ring + cold wind puff | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_fireball.wav` | `fireball` | Spell (Comet Impact) | `scripts/build-spell-sfx.mjs` (Track 2, replaced) | Punchy meteor impact sub-thump + roaring fire crackle burst | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_heal.wav` | `heal` | Spell (Heal) | `scripts/build-spell-sfx.mjs` (Track 2, replaced) | Warm radiant harmonic chime + gentle shimmer breath | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_crit.wav` | `crit` | Spell / Crit | `scripts/build-spell-sfx.mjs` (Track 2, replaced) | Crisp incisive metallic/crystal precision ding (high mobile clarity) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_spell_comet_incoming.wav` | `spell_comet_incoming` | Spell (Comet Windup) | `scripts/build-spell-sfx.mjs` (Track 2, new) | Descending whistling fiery comet streak sized for ~1.20s flight (`~1.05–1.20s`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_spell_arrow_rain.wav` | `spell_arrow_rain` | Spell (Arrow Rain Impact) | `scripts/build-spell-sfx.mjs` (Track 2, new) | 7 irregularly spaced impactful ground thuds + feathered arrow impacts | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_spell_volley_whoosh.wav` | `spell_volley_whoosh` | Spell (Volley Windup) | `scripts/build-spell-sfx.mjs` (Track 2, new) | Crisp multi-arrow / starlight volley release whoosh (`~0.28–0.35s`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_spell_starfall.wav` | `spell_starfall` | Spell (Starfall Impact) | `scripts/build-spell-sfx.mjs` (Track 2, new) | Celestial whoosh + 7 firecracker-like starry bursts | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_spell_solar_flare.wav` | `spell_solar_flare` | Spell (Solar Flare) | `scripts/build-spell-sfx.mjs` (Track 2, new) | ~55ms glowing swell into radiant sunburst boom + metallic bronze shimmer | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_spell_barrel_roll.wav` | `spell_barrel_roll` | Spell (Barrel Roll Windup) | `scripts/build-spell-sfx.mjs` (Track 2, new) | Weighty tumbling oak cask thuds + sizzling powder fuse (`~0.52s`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_death_enemy.wav` | `death_enemy` | Death (Slapstick KO) | `scripts/build-world-sfx.mjs` (Track 4) | Bouncy cartoon pop + comical pitch-drop whoop | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_death_boss.wav` | `death_boss` | Death (Boss KO) | `scripts/build-world-sfx.mjs` (Track 4) | Dramatic multi-thud giant topple + dusty boom | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_ko_goblin.wav` | `ko_goblin` | Death (Goblin / Swarm KO) | `scripts/build-world-sfx.mjs` (Track 4) | High-pitched slapstick squeak-pop | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_ko_brute.wav` | `ko_brute` | Death (Orc Brute KO) | `scripts/build-world-sfx.mjs` (Track 4) | Heavy comical timber-fall thud + low grunt-puff | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_crownward.wav` | `deploy_crownward` | Deploy (Humans) | `scripts/build-world-sfx.mjs` (Track 4) | Royal steel unsheathe + crisp brass-steel ring | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_orcs.wav` | `deploy_orcs` | Deploy (Orcs) | `scripts/build-world-sfx.mjs` (Track 4) | Punchy war-drum skin thump + wooden rim knock | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_sylvan.wav` | `deploy_sylvan` | Deploy (Elves) | `scripts/build-world-sfx.mjs` (Track 4) | Leaf-breeze whoosh + warm Karplus-Strong harp pluck | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_solar.wav` | `deploy_solar` | Deploy (Spartans) | `scripts/build-world-sfx.mjs` (Track 4) | Spartan bronze shield-and-spear clack | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_pyre.wav` | `deploy_pyre` | Deploy (Wizards) | `scripts/build-world-sfx.mjs` (Track 4) | Ember spark + resonant arcane crystal chime (non-melodic) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_deploy_building.wav` | `deploy_building` | Deploy (Building) | `scripts/build-world-sfx.mjs` (Track 4) | Heavy timber-and-masonry placement thud | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_summon_armor.wav` | `summon_armor` | Summon Layer (Tank) | `scripts/build-world-sfx.mjs` (Track 4) | Layered chainmail/plate clink | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_summon_cloth.wav` | `summon_cloth` | Summon / Card Layer | `scripts/build-world-sfx.mjs` (Track 4) | Crisp card/cloak fabric slide whoosh | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_card_place.wav` | `card_place` | Card / Summon Snap | `scripts/build-world-sfx.mjs` (Track 4) | Tactile tabletop card snap | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_cache_mana.wav` | `cache_mana` | Cache Break (Mana) | `scripts/build-world-sfx.mjs` (Track 4) | Sparkling mana crystal shatter + bright chime | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_cache_crate.wav` | `cache_crate` | Cache Break (Crate) | `scripts/build-world-sfx.mjs` (Track 4) | Splintering supply crate pop + coin clink | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_cache_drum.wav` | `cache_drum` | Cache Break (Drum) | `scripts/build-world-sfx.mjs` (Track 4) | Resonant rallying war-drum burst | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_ui_click.wav` | `ui_click` | UI Tap (Compact) | `scripts/build-world-sfx.mjs` (Track 4) | Crisp tactile wood-and-click button tap (`5–9 KiB`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_ui_deny.wav` | `ui_deny` | UI Deny (Compact) | `scripts/build-world-sfx.mjs` (Track 4) | Short warm two-tone buzz-bonk deny (`5–9 KiB`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_scroll_open.wav` | `scroll_open` | UI / Draft Scroll (Compact) | `scripts/build-world-sfx.mjs` (Track 4) | Short parchment flip rustle (`5–9 KiB`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_jingle_boon.wav` | `jingle_boon` | Progression Chime (Common/Uncommon Boon & Card Upgrade) | `scripts/build-reward-stingers.mjs` (Locked 6/13) | Warm crisp G-major 2-note harp + crystal bell flourish | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_jingle_upgrade.wav` | `jingle_upgrade` | Progression Fanfare (Building Upgrade Base) | `scripts/build-reward-stingers.mjs` (Locked 9/13) | Warm masonry hammer tap + uplifting G-major 3-note chime | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_sheep_baa.wav` | `sheep_baa` | Critters & Villagers (Sheep Poke) | Project-Original Web Audio Synthesis (Locked 1/4) | `OfflineAudioContext` glottal-formant sheep bleat | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_chicken_cluck.wav` | `chicken_cluck` | Critters & Villagers (Chicken Poke) | Project-Original Web Audio Synthesis (Locked 2/4) | `OfflineAudioContext` glottal-formant chicken cluck | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_villager_poke.wav` | `villager_poke` | Critters & Villagers (Villager Poke — Male) | Project-Original Gemini TTS (`Puck`, Locked 3/4) | `gemini-3.8-flash-tts` normalized via `OfflineAudioContext` | `22,050 Hz mono 16-bit PCM` | Project Asset |
| `public/audio/sfx_villager_poke_f.wav` | `villager_poke_f` | Critters & Villagers (Villager Poke — Female) | Project-Original Gemini TTS (`Achernar`, Locked 4/4) | `gemini-3.8-flash-tts` `"Hello!"` trimmed/normalized (`-1.5 dBFS`) | `22,050 Hz mono 16-bit PCM` | Project Asset |
| `public/audio/sfx_fanfare_victory.wav` | `fanfare_victory` | Fanfare (Victory) | `scripts/build-reward-stingers.mjs` (Locked 1/13) | Warm orchestral brass/chime major fanfare | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_fanfare_defeat.wav` | `fanfare_defeat` | Fanfare (Defeat) | `scripts/build-reward-stingers.mjs` (Locked 2/13) | 3-note cartoon slapstick brass womp-womp-wooooomp (`Ab3->G3->Gb3`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_horn_wave.wav` | `horn_wave` | Horn (Wave Start) | `scripts/build-reward-stingers.mjs` (Locked 3/13) | Brisk warm battle horn call | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_horn_boss.wav` | `horn_boss` | Horn (Boss Entrance) | `scripts/build-reward-stingers.mjs` (Locked 4/13) | Warm unison chorus war-horn + resonant timpani + hall reverb | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_overtime_horn.wav` | `overtime_horn` | Horn (Overtime Frenzy) | `scripts/build-reward-stingers.mjs` (Locked 5/13) | Urgent brass/timpani frenzy stinger | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_jingle_boon_rare.wav` | `jingle_boon_rare` | Progression Chime (Rare Boon / Unlock / Relic Base) | `scripts/build-reward-stingers.mjs` (Locked 7/13) | Warm G-major 4-note ascending harp + crystal bell arpeggio | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_jingle_boon_heroic.wav` | `jingle_boon_heroic` | Progression Fanfare (Unified Heroic Reward) | `scripts/build-reward-stingers.mjs` (Locked 8/13) | Unified G-major harp sweep + horn swell + celestial bell (Heroic Boon, Ambush 10/10, Ascended Discovery/Awaken, Milestones) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_chest_relic.wav` | `chest_relic` | Loot / Relic Chest | `scripts/build-reward-stingers.mjs` (Locked 10/13) | Heavy chest latch + luminous G-major relic bell reveal | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_trade_coins.wav` | `trade_coins` | Loot / Royal Trader & Plunder | `scripts/build-reward-stingers.mjs` (Locked 11/13) | Crisp pouch clink + bright coin shimmer with 0.84s natural ring-out | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_mana_ready.wav` | `mana_ready` | Battle Cue (Max Mana & Blessing) | `scripts/build-reward-stingers.mjs` (Locked 12/13) | Gentle crystalline G-major bell ping (`G5 -> D6`) | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |
| `public/audio/sfx_tower_collapse.wav` | `tower_collapse` | Combat (Tower Destroy) | `scripts/build-reward-stingers.mjs` (Locked 13/13) | Heavy stone tower collapse boom + crumbling boulder bursts + rubble dust | `22,050 Hz mono 16-bit PCM` | CC0 1.0 (Project Original) |

---

## Bundled Instrumental Music Loops (`public/audio/music_*.mp3`)

All 5 bespoke instrumental music loops were generated as a unified *Kingdom Rush / Clash Royale* cartoon-fantasy soundtrack using **Google Gemini API — `lyria-4`** (Paid Tier, 44.1 kHz stereo MP3, zero vocals/lyrics/choir, `~11.23 MiB` total across all 5 tracks; zero `.ogg` files). At runtime, `prepareSeamlessMusicBuffer()` in `src/game/audio.ts` trims leading/trailing MP3 silence padding (`|s| < 0.008`), applies an equal-power tail-to-intro loop crossfade (up to `2.0s` / `8%`), and applies gentle uniform RMS loudness leveling (`targetRms = 0.17`, gain `[0.55, 1.85]`, peak `<= 0.94`) so every track loops cleanly at matched volume.

| Bundled File | Mode (`BUNDLED_MUSIC_FILES`) | Model & Style | Size / Duration | Format |
|---|---|---|---|---|
| `public/audio/music_castle.mp3` | `castle` / `crownward` | `lyria-4` — Castle Hub (116 BPM, D major: lute, mandolin, flute, strings, French horn) | `2090.6 KiB` / `88.87s` | 44.1 kHz stereo MP3 |
| `public/audio/music_sylvan.mp3` | `sylvan` | `lyria-4` — Elven Greatwood (134 BPM, G major: Celtic fiddle, harp, flute, marching snare, bodhrán) | `2356.6 KiB` / `100.22s` | 44.1 kHz stereo MP3 |
| `public/audio/music_solar.mp3` | `solar` | `lyria-4` — Spartan Sun-Gorge (130 BPM, C major: brass fanfare, frame drums, war-toms, soaring strings) | `2348.8 KiB` / `99.89s` | 44.1 kHz stereo MP3 |
| `public/audio/music_orcs.mp3` | `orcs` | `lyria-4` — Orc War-Marsh (136 BPM, A minor→C major: tribal war drums, cheeky staccato bassoon, racing fiddle) | `2352.7 KiB` / `100.06s` | 44.1 kHz stereo MP3 |
| `public/audio/music_pyre.mp3` | `pyre` | `lyria-4` — Wizard Ember-Spire (138 BPM, E minor→G major: sparkling pizzicato, celesta, heroic brass, clockwork percussion) | `2349.9 KiB` / `99.94s` | 44.1 kHz stereo MP3 |

*(Note: Previous OpenGameArt CC0 1.0 placeholder tracks were replaced after Paid Tier `lyria-4` access was enabled on the user's Google AI Ultra-backed Gemini API project. Procedural Web Audio synth fallback remains intact if any `.mp3` is removed.)*

## License Text Summary (CC0 1.0 Universal)

> The person who associated a work with this deed has dedicated the work to the public domain by waiving all of his or her rights to the work worldwide under copyright law, including all related and neighboring rights, to the extent allowed by law. You can copy, modify, distribute and perform the work, even for commercial purposes, all without asking permission.
