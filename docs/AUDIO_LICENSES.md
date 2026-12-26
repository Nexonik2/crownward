# Crownward Audio Licenses & Provenance

All bundled sound effects in `public/audio/` are genuine open-source assets dedicated to the public domain under **Creative Commons CC0 1.0 Universal** (`https://creativecommons.org/publicdomain/zero/1.0/`), allowing free commercial and non-commercial use, modification, and redistribution without mandatory attribution.

All bundled `.wav` clips were trimmed of excess leading/trailing silence and standardized to **16-bit PCM, mono, 22050 Hz** so `AudioContext.decodeAudioData()` works reliably across desktop browsers and iOS Safari / WKWebView (YouTube Playables) within a compact `~714 KB` footprint (44 `.wav` files).

---

## Upstream CC0 1.0 Packs Used

| Pack Name | Author | License | Upstream Source URL | Mirror / Archive Reference |
|---|---|---|---|---|
| **RPG Sound Pack** | artisticdude | CC0 1.0 Universal | `https://opengameart.org/content/rpg-sound-pack` (`rpg_sound_pack.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-rpg-pack/`) |
| **Battle Sound Effects** | Ogrebane | CC0 1.0 Universal | `https://opengameart.org/content/battle-sound-effects` (`battle_sound_effects_0.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-battle/`) |
| **512 Sound Effects Collection** | SubspaceAudio (Juhani Junkala) | CC0 1.0 Universal | `https://opengameart.org/content/512-sound-effects-8-bit-style` (`The Essential Retro Video Game Sound Effects Collection [512 sounds].zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-512-retro/`) |
| **Level Up / Power Up / Coin (13 Sounds)** | wobbleboxx | CC0 1.0 Universal | `https://opengameart.org/content/level-up-power-up-coin-get-13-sounds` (`SoundPack01.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-levelup-powerup/`) |
| **GUI Sound Effects** | LokiF | CC0 1.0 Universal | `https://opengameart.org/content/gui-sound-effects` (`GUI_Sound_Effects_by_Lokif`) | `Mcamento8/open-game-sfx-index` (`audio/oga-gui-lokif/`) |

---

## Bundled File Mapping (`public/audio/`)

| Bundled File | `SfxSampleKey` | Category | Source Pack | Original Filename | License |
|---|---|---|---|---|---|
| `public/audio/sfx_hit.wav` | `hit` | Impact / Get-Hit | 512 Sound Effects Collection | `General Sounds/Simple Damage Sounds/sfx_damage_hit1.wav` | CC0 1.0 |
| `public/audio/sfx_hit_heavy.wav` | `hit_heavy` | Impact / Get-Hit | 512 Sound Effects Collection | `General Sounds/Impacts/sfx_sounds_impact12.wav` | CC0 1.0 |
| `public/audio/sfx_shield_break.wav` | `shield_break` | Impact / Shield | RPG Sound Pack | `RPG Sound Pack/inventory/metal-ringing.wav` | CC0 1.0 |
| `public/audio/sfx_heavy_slam.wav` | `heavy_slam` | Impact / Slam | 512 Sound Effects Collection | `Explosions/Shortest/sfx_exp_shortest_hard5.wav` | CC0 1.0 |
| `public/audio/sfx_attack_sword.wav` | `attack_sword` | Attack | Battle Sound Effects | `battle_sound_effects/swish_2.wav` | CC0 1.0 |
| `public/audio/sfx_attack_arrow.wav` | `attack_arrow` | Attack | Battle Sound Effects | `battle_sound_effects/Bow.wav` | CC0 1.0 |
| `public/audio/sfx_attack_arcane.wav` | `attack_arcane` | Attack | RPG Sound Pack | `RPG Sound Pack/battle/magic1.wav` | CC0 1.0 |
| `public/audio/sfx_attack_bombard.wav` | `attack_bombard` | Attack | 512 Sound Effects Collection | `Weapons/Cannon/sfx_wpn_cannon4.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_spell.wav` | `deploy_spell` | Spell | Level Up / Power Up / Coin | `Rise01.wav` | CC0 1.0 |
| `public/audio/sfx_frost.wav` | `frost` | Spell | Level Up / Power Up / Coin | `Rise06.wav` | CC0 1.0 |
| `public/audio/sfx_fireball.wav` | `fireball` | Spell | 512 Sound Effects Collection | `Explosions/Short/sfx_exp_short_hard1.wav` | CC0 1.0 |
| `public/audio/sfx_heal.wav` | `heal` | Spell | Level Up / Power Up / Coin | `Rise02.wav` | CC0 1.0 |
| `public/audio/sfx_crit.wav` | `crit` | Spell / Crit | 512 Sound Effects Collection | `General Sounds/Coins/sfx_coin_double2.wav` | CC0 1.0 |
| `public/audio/sfx_death_enemy.wav` | `death_enemy` | Death (Slapstick KO) | 512 Sound Effects Collection | `Explosions/Shortest/sfx_exp_shortest_soft7.wav` | CC0 1.0 |
| `public/audio/sfx_death_boss.wav` | `death_boss` | Death (Boss KO) | 512 Sound Effects Collection | `Explosions/Short/sfx_exp_short_hard5.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_crownward.wav` | `deploy_crownward` | Deploy (Humans) | RPG Sound Pack | `RPG Sound Pack/battle/sword-unsheathe.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_orcs.wav` | `deploy_orcs` | Deploy (Orcs) | 512 Sound Effects Collection | `General Sounds/Impacts/sfx_sounds_impact11.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_sylvan.wav` | `deploy_sylvan` | Deploy (Elves) | RPG Sound Pack | `RPG Sound Pack/interface/interface2.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_solar.wav` | `deploy_solar` | Deploy (Spartans) | RPG Sound Pack | `RPG Sound Pack/inventory/armor-light.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_pyre.wav` | `deploy_pyre` | Deploy (Wizards) | Level Up / Power Up / Coin | `FX01.wav` | CC0 1.0 |
| `public/audio/sfx_deploy_building.wav` | `deploy_building` | Deploy (Building) | RPG Sound Pack | `RPG Sound Pack/world/door.wav` | CC0 1.0 |
| `public/audio/sfx_cache_mana.wav` | `cache_mana` | Cache Break (Mana) | RPG Sound Pack | `RPG Sound Pack/inventory/coin.wav` | CC0 1.0 |
| `public/audio/sfx_cache_crate.wav` | `cache_crate` | Cache Break (Crate) | RPG Sound Pack | `RPG Sound Pack/inventory/wood-small.wav` | CC0 1.0 |
| `public/audio/sfx_cache_drum.wav` | `cache_drum` | Cache Break (Drum) | 512 Sound Effects Collection | `General Sounds/Fanfares/sfx_sounds_fanfare1.wav` | CC0 1.0 |
| `public/audio/sfx_attack_heavy_slash.wav` | `attack_heavy_slash` | Attack (Heavy Melee) | Battle Sound Effects | `battle_sound_effects/swish_4.wav` | CC0 1.0 |
| `public/audio/sfx_attack_spear.wav` | `attack_spear` | Attack (Thrust / Jab) | RPG Sound Pack | `RPG Sound Pack/battle/swing2.wav` | CC0 1.0 |
| `public/audio/sfx_attack_crossbow.wav` | `attack_crossbow` | Attack (Bolt Snap) | RPG Sound Pack | `RPG Sound Pack/battle/swing3.wav` | CC0 1.0 |
| `public/audio/sfx_attack_fire.wav` | `attack_fire` | Attack (Fire Cast) | RPG Sound Pack | `RPG Sound Pack/battle/spell.wav` | CC0 1.0 |
| `public/audio/sfx_attack_blunt.wav` | `attack_blunt` | Attack (Blunt Swing) | 512 Sound Effects Collection | `Weapons/Melee/sfx_wpn_punch2.wav` | CC0 1.0 |
| `public/audio/sfx_hit_slash.wav` | `hit_slash` | Impact (Blade) | 512 Sound Effects Collection | `General Sounds/Simple Damage Sounds/sfx_damage_hit4.wav` | CC0 1.0 |
| `public/audio/sfx_hit_pierce.wav` | `hit_pierce` | Impact (Arrow / Spear) | 512 Sound Effects Collection | `General Sounds/Simple Damage Sounds/sfx_damage_hit7.wav` | CC0 1.0 |
| `public/audio/sfx_hit_blunt.wav` | `hit_blunt` | Impact (Blunt / Crush) | 512 Sound Effects Collection | `General Sounds/Impacts/sfx_sounds_impact7.wav` | CC0 1.0 |
| `public/audio/sfx_hit_fire.wav` | `hit_fire` | Impact (Fire / Ignite) | 512 Sound Effects Collection | `Explosions/Shortest/sfx_exp_shortest_soft3.wav` | CC0 1.0 |
| `public/audio/sfx_hit_arcane.wav` | `hit_arcane` | Impact (Arcane / Frost) | Level Up / Power Up / Coin | `FX02.wav` | CC0 1.0 |
| `public/audio/sfx_hit_armor.wav` | `hit_armor` | Impact (Armor / Block) | RPG Sound Pack | `RPG Sound Pack/inventory/metal-small2.wav` | CC0 1.0 |
| `public/audio/sfx_hit_stone.wav` | `hit_stone` | Impact (Masonry) | 512 Sound Effects Collection | `General Sounds/Impacts/sfx_sounds_impact3.wav` | CC0 1.0 |
| `public/audio/sfx_hit_wood.wav` | `hit_wood` | Impact (Timber) | 512 Sound Effects Collection | `General Sounds/Impacts/sfx_sounds_impact1.wav` | CC0 1.0 |
| `public/audio/sfx_summon_armor.wav` | `summon_armor` | Summon Layer (Tank) | RPG Sound Pack | `RPG Sound Pack/inventory/chainmail1.wav` | CC0 1.0 |
| `public/audio/sfx_summon_cloth.wav` | `summon_cloth` | Summon / Card Layer | RPG Sound Pack | `RPG Sound Pack/inventory/cloth.wav` | CC0 1.0 |
| `public/audio/sfx_ui_click.wav` | `ui_click` | UI Tap | GUI Sound Effects | `GUI_Sound_Effects_by_Lokif/click.wav` | CC0 1.0 |
| `public/audio/sfx_ui_deny.wav` | `ui_deny` | UI Deny | GUI Sound Effects | `GUI_Sound_Effects_by_Lokif/negative.wav` | CC0 1.0 |
| `public/audio/sfx_jingle_boon.wav` | `jingle_boon` | Progression Chime | Level Up / Power Up / Coin | `Upper01.wav` | CC0 1.0 |
| `public/audio/sfx_jingle_upgrade.wav` | `jingle_upgrade` | Progression Fanfare | 512 Sound Effects Collection | `General Sounds/Fanfares/sfx_sounds_fanfare2.wav` | CC0 1.0 |
| `public/audio/sfx_coin_plunder.wav` | `coin_plunder` | Loot / Plunder | Level Up / Power Up / Coin | `Coin01.wav` | CC0 1.0 |

## License Text Summary (CC0 1.0 Universal)

> The person who associated a work with this deed has dedicated the work to the public domain by waiving all of his or her rights to the work worldwide under copyright law, including all related and neighboring rights, to the extent allowed by law. You can copy, modify, distribute and perform the work, even for commercial purposes, all without asking permission.
