# Crownward Audio Licenses & Provenance

All bundled sound effects in `public/audio/` are genuine open-source assets dedicated to the public domain under **Creative Commons CC0 1.0 Universal** (`https://creativecommons.org/publicdomain/zero/1.0/`), allowing free commercial and non-commercial use, modification, and redistribution without mandatory attribution.

All bundled `.wav` clips were trimmed of excess leading/trailing silence and standardized to **16-bit PCM, mono, 22050 Hz** so `AudioContext.decodeAudioData()` works reliably across desktop browsers and iOS Safari / WKWebView (YouTube Playables) within a compact `~734 KiB` footprint (48 `.wav` files).

---

## Upstream CC0 1.0 Packs Used

| Pack Name | Author | License | Upstream Source URL | Mirror / Archive Reference |
|---|---|---|---|---|
| **Impact Sounds** | Kenney | CC0 1.0 Universal | `https://kenney.nl/assets/impact-sounds` | `Mcamento8/open-game-sfx-index` (`audio/impact-sounds/`) |
| **RPG Audio** | Kenney | CC0 1.0 Universal | `https://kenney.nl/assets/rpg-audio` | `Mcamento8/open-game-sfx-index` (`audio/rpg-audio/`) |
| **Casino Audio** | Kenney | CC0 1.0 Universal | `https://kenney.nl/assets/casino-audio` | `Mcamento8/open-game-sfx-index` (`audio/casino-audio/`) |
| **Interface Sounds** | Kenney | CC0 1.0 Universal | `https://kenney.nl/assets/interface-sounds` | `Mcamento8/open-game-sfx-index` (`audio/interface-sounds/`) |
| **Music Jingles** | Kenney | CC0 1.0 Universal | `https://kenney.nl/assets/music-jingles` | `Mcamento8/open-game-sfx-index` (`audio/music-jingles/`) |
| **RPG Sound Pack** | artisticdude | CC0 1.0 Universal | `https://opengameart.org/content/rpg-sound-pack` (`rpg_sound_pack.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-rpg-pack/`) |
| **Battle Sound Effects** | Ogrebane | CC0 1.0 Universal | `https://opengameart.org/content/battle-sound-effects` (`battle_sound_effects_0.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-battle/`) |

---

## Bundled File Mapping (`public/audio/`)

| Bundled File | `SfxSampleKey` | Category | Source Pack | Original Filename | License |
|---|---|---|---|---|---|
| `public/audio/sfx_hit.wav` | `hit` | Impact / Get-Hit | Impact Sounds | `impactPunch_medium_001.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_heavy.wav` | `hit_heavy` | Impact / Get-Hit | Impact Sounds | `impactPunch_heavy_002.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_slash.wav` | `hit_slash` | Impact (Blade) | RPG Audio | `knifeSlice.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_pierce.wav` | `hit_pierce` | Impact (Arrow / Spear) | Impact Sounds | `impactWood_light_002.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_blunt.wav` | `hit_blunt` | Impact (Blunt / Crush) | Impact Sounds | `impactPunch_heavy_004.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_fire.wav` | `hit_fire` | Impact (Fire / Ignite) | Impact Sounds | `impactSoft_heavy_001.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_arcane.wav` | `hit_arcane` | Impact (Arcane / Frost) | Interface Sounds | `glass_004.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_armor.wav` | `hit_armor` | Impact (Armor / Block) | Impact Sounds | `impactPlate_heavy_001.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_stone.wav` | `hit_stone` | Impact (Masonry) | Impact Sounds | `impactMining_001.ogg` | CC0 1.0 |
| `public/audio/sfx_hit_wood.wav` | `hit_wood` | Impact (Timber) | Impact Sounds | `impactPlank_medium_002.ogg` | CC0 1.0 |
| `public/audio/sfx_shield_break.wav` | `shield_break` | Impact / Shield | RPG Sound Pack | `RPG Sound Pack/inventory/metal-ringing.wav` | CC0 1.0 |
| `public/audio/sfx_heavy_slam.wav` | `heavy_slam` | Impact / Slam | Impact Sounds | `impactMining_004.ogg` | CC0 1.0 |
| `public/audio/sfx_attack_sword.wav` | `attack_sword` | Attack | Battle Sound Effects | `battle_sound_effects/swish_2.wav` | CC0 1.0 |
| `public/audio/sfx_attack_heavy_slash.wav` | `attack_heavy_slash` | Attack (Heavy Melee) | Battle Sound Effects | `battle_sound_effects/swish_4.wav` | CC0 1.0 |
| `public/audio/sfx_attack_spear.wav` | `attack_spear` | Attack (Thrust / Jab) | RPG Sound Pack | `RPG Sound Pack/battle/swing2.wav` | CC0 1.0 |
| `public/audio/sfx_attack_blunt.wav` | `attack_blunt` | Attack (Blunt Swing) | RPG Audio | `chop.ogg` | CC0 1.0 |
| `public/audio/sfx_attack_arrow.wav` | `attack_arrow` | Attack | Battle Sound Effects | `battle_sound_effects/Bow.wav` | CC0 1.0 |
| `public/audio/sfx_attack_crossbow.wav` | `attack_crossbow` | Attack (Bolt Snap) | RPG Audio | `metalLatch.ogg` | CC0 1.0 |
| `public/audio/sfx_attack_fire.wav` | `attack_fire` | Attack (Fire Cast) | RPG Sound Pack | `RPG Sound Pack/battle/spell.wav` | CC0 1.0 |
| `public/audio/sfx_attack_arcane.wav` | `attack_arcane` | Attack | RPG Sound Pack | `RPG Sound Pack/battle/magic1.wav` | CC0 1.0 |
| `public/audio/sfx_attack_bombard.wav` | `attack_bombard` | Attack | Impact Sounds | `impactBell_heavy_000.ogg` | CC0 1.0 |
| `public/audio/sfx_deploy_spell.wav` | `deploy_spell` | Spell | Interface Sounds | `open_003.ogg` | CC0 1.0 |
| `public/audio/sfx_frost.wav` | `frost` | Spell | Impact Sounds | `impactGlass_heavy_001.ogg` | CC0 1.0 |
| `public/audio/sfx_fireball.wav` | `fireball` | Spell | Impact Sounds | `impactSoft_heavy_004.ogg` | CC0 1.0 |
| `public/audio/sfx_heal.wav` | `heal` | Spell | Interface Sounds | `confirmation_002.ogg` | CC0 1.0 |
| `public/audio/sfx_crit.wav` | `crit` | Spell / Crit | Impact Sounds | `impactBell_heavy_003.ogg` | CC0 1.0 |
| `public/audio/sfx_death_enemy.wav` | `death_enemy` | Death (Slapstick KO) | Impact Sounds | `impactSoft_medium_002.ogg` | CC0 1.0 |
| `public/audio/sfx_death_boss.wav` | `death_boss` | Death (Boss KO) | RPG Sound Pack | `RPG Sound Pack/NPC/giant/giant2.wav` | CC0 1.0 |
| `public/audio/sfx_ko_goblin.wav` | `ko_goblin` | Death (Goblin / Swarm KO) | RPG Sound Pack | `RPG Sound Pack/NPC/beetle/bite-small.wav` | CC0 1.0 |
| `public/audio/sfx_ko_brute.wav` | `ko_brute` | Death (Orc Brute KO) | RPG Sound Pack | `RPG Sound Pack/NPC/ogre/ogre1.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_crownward.wav` | `deploy_crownward` | Deploy (Humans) | RPG Sound Pack | `RPG Sound Pack/battle/sword-unsheathe.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_orcs.wav` | `deploy_orcs` | Deploy (Orcs) | Impact Sounds | `impactWood_heavy_002.ogg` | CC0 1.0 |
| `public/audio/sfx_deploy_sylvan.wav` | `deploy_sylvan` | Deploy (Elves) | Interface Sounds | `pluck_002.ogg` | CC0 1.0 |
| `public/audio/sfx_deploy_solar.wav` | `deploy_solar` | Deploy (Spartans) | RPG Sound Pack | `RPG Sound Pack/inventory/armor-light.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_pyre.wav` | `deploy_pyre` | Deploy (Wizards) | Interface Sounds | `glass_001.ogg` | CC0 1.0 |
| `public/audio/sfx_deploy_building.wav` | `deploy_building` | Deploy (Building) | RPG Sound Pack | `RPG Sound Pack/world/door.wav` | CC0 1.0 |
| `public/audio/sfx_summon_armor.wav` | `summon_armor` | Summon Layer (Tank) | RPG Sound Pack | `RPG Sound Pack/inventory/chainmail1.wav` | CC0 1.0 |
| `public/audio/sfx_summon_cloth.wav` | `summon_cloth` | Summon / Card Layer | Casino Audio | `card-slide-2.ogg` | CC0 1.0 |
| `public/audio/sfx_card_place.wav` | `card_place` | Card / Summon Snap | Casino Audio | `card-place-2.ogg` | CC0 1.0 |
| `public/audio/sfx_cache_mana.wav` | `cache_mana` | Cache Break (Mana) | RPG Sound Pack | `RPG Sound Pack/inventory/coin.wav` | CC0 1.0 |
| `public/audio/sfx_cache_crate.wav` | `cache_crate` | Cache Break (Crate) | RPG Sound Pack | `RPG Sound Pack/inventory/wood-small.wav` | CC0 1.0 |
| `public/audio/sfx_cache_drum.wav` | `cache_drum` | Cache Break (Drum) | Music Jingles | `jingles_HIT01.ogg` | CC0 1.0 |
| `public/audio/sfx_ui_click.wav` | `ui_click` | UI Tap | Interface Sounds | `click_003.ogg` | CC0 1.0 |
| `public/audio/sfx_ui_deny.wav` | `ui_deny` | UI Deny | Interface Sounds | `error_005.ogg` | CC0 1.0 |
| `public/audio/sfx_scroll_open.wav` | `scroll_open` | UI / Draft Scroll | RPG Audio | `bookFlip2.ogg` | CC0 1.0 |
| `public/audio/sfx_jingle_boon.wav` | `jingle_boon` | Progression Chime | Interface Sounds | `confirmation_003.ogg` | CC0 1.0 |
| `public/audio/sfx_jingle_upgrade.wav` | `jingle_upgrade` | Progression Fanfare | Music Jingles | `jingles_PIZZI10.ogg` | CC0 1.0 |
| `public/audio/sfx_coin_plunder.wav` | `coin_plunder` | Loot / Plunder | RPG Audio | `handleCoins.ogg` | CC0 1.0 |

## License Text Summary (CC0 1.0 Universal)

> The person who associated a work with this deed has dedicated the work to the public domain by waiving all of his or her rights to the work worldwide under copyright law, including all related and neighboring rights, to the extent allowed by law. You can copy, modify, distribute and perform the work, even for commercial purposes, all without asking permission.
