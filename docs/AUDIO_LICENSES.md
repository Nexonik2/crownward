# Crownward Audio Licenses & Provenance

All bundled sound effects in `public/audio/` are genuine open-source assets dedicated to the public domain under **Creative Commons CC0 1.0 Universal** (`https://creativecommons.org/publicdomain/zero/1.0/`), allowing free commercial and non-commercial use, modification, and redistribution without mandatory attribution.

All bundled `.wav` clips were trimmed of excess leading/trailing silence and standardized to **16-bit PCM, mono, 22050 Hz** so `AudioContext.decodeAudioData()` works reliably across desktop browsers and iOS Safari / WKWebView (YouTube Playables) within a compact `~473 KB` footprint.

---

## Upstream CC0 1.0 Packs Used

| Pack Name | Author | License | Upstream Source URL | Mirror / Archive Reference |
|---|---|---|---|---|
| **RPG Sound Pack** | artisticdude | CC0 1.0 Universal | `https://opengameart.org/content/rpg-sound-pack` (`rpg_sound_pack.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-rpg-pack/`) |
| **Battle Sound Effects** | Ogrebane | CC0 1.0 Universal | `https://opengameart.org/content/battle-sound-effects` (`battle_sound_effects_0.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-battle/`) |
| **512 Sound Effects Collection** | SubspaceAudio (Juhani Junkala) | CC0 1.0 Universal | `https://opengameart.org/content/512-sound-effects-8-bit-style` (`The Essential Retro Video Game Sound Effects Collection [512 sounds].zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-512-retro/`) |
| **Level Up / Power Up / Coin (13 Sounds)** | wobbleboxx | CC0 1.0 Universal | `https://opengameart.org/content/level-up-power-up-coin-get-13-sounds` (`SoundPack01.zip`) | `Mcamento8/open-game-sfx-index` (`audio/oga-levelup-powerup/`) |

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

## License Text Summary (CC0 1.0 Universal)

> The person who associated a work with this deed has dedicated the work to the public domain by waiving all of his or her rights to the work worldwide under copyright law, including all related and neighboring rights, to the extent allowed by law. You can copy, modify, distribute and perform the work, even for commercial purposes, all without asking permission.
