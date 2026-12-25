# Crownward — 5-Faction & 10-Commander Design Bible

This document is the single source of truth for **Crownward**'s faction roster, `2 / 4 / 6` synergy math, progression architecture, and per-faction art direction. All designs strictly follow **YouTube Playables E-rated cartoon slapstick safety** (no blood, gore, wounds, lingering corpses, or realistic burning/destruction).

---

## 1. Core Design Rules

- **Single Flagship Game & Shared Capital Hub:** All factions live inside **Crownward Citadel** using one clean 4-resource economy (`Coins`, `Wood`, `Stone`, `Gems`).
  - **Castle Buildings** primarily consume **`Wood + Stone`** (with light Coins).
  - **Card Unlocks & Lv.1–5 Upgrades** primarily consume **`Coins + Gems`** (with Boss Royal War Chests every 10th wave paying out big `Coins + Gems` bursts).
- **Horizontal Unit Power Ceiling:** Every faction's cards level from **`Lv.1 → Lv.5`** with the same power ceiling and milestone mini-traits at Lv.3 & Lv.5 so early favorites remain viable at Wave 100.
- **Deck-Based Always-On `2 / 4 / 6` Synergies:**
  - Synergies count **cards in your 8-card deck** (plus in-run **Faction Emblem** decrees), **never** live units on the field — so buffs never flicker on/off mid-brawl.
  - **Commanders are NOT part of the 8-card deck and grant `0` trait count.** With 8 cards and even thresholds (`2 / 4 / 6`), every split lands cleanly with zero wasted points (`6+2`, `4+4`, `4+2+2`, `2+2+2+2`).
  - **`(6)` is always a non-linear Capstone payoff** rewarding deep commitment over flat linear scaling.
- **Unlock Flow (Resources + Milestones):**
  - Beating a World milestone (`Wave 20 ★`) unlocks that Realm's **Faction Hall** + gifts **Commander #1 + 2 starter cards** immediately.
  - Mastery milestones (Wave 30, Gate Breaks, Roots/Marks, Spells Cast) unlock **Commander #2 (Subfaction B)**.
- **Keep Melee Retaliatory Thorns:** In addition to active Commander volleys and Masons' Guild flanking turrets, melee enemies striking the Royal Keep take **retaliatory thorns damage + upward knockback** scaled by Masons' Guild so cheap 1-HP leaks cannot chew down the Keep for free.
- **Escalating Complexity Ramp:** Individual unit silhouettes remain 1-sentence readable; faction depth scales cleanly from World 1 (`★☆☆☆☆`) to World 5 (`★★★★★`), with the wildest rule-bending combos living in Faction Capstones, Commander Actives, and deck-aware Roguelite Decrees.

---

## 2. The 5 Factions (10 Subfactions & Commanders)

### World 1 (`★☆☆☆☆`) — Humans *(Crownward · Starter)*
**Theme:** Shields, Priests & Stalwart Defense (leaves attack-speed scaling to Orcs).
- **Core Trait (`2 / 4 / 6` — Royal Shield):**
  - **`(2)`**: Units spawn with a **15% Max HP** golden shield.
  - **`(4)`**: **28% Max HP** shield + regenerates `+4%/s` shield out of combat (`3s`).
  - **`(6)` Capstone**: **40% Max HP** shield + breaking a shield pulses a golden heal wave (`12% Max HP` to nearby allies).
- **Commanders:**
  - **King / Queen of Crownward** *(Royal Vanguard — Starter)*:
    - *Passive:* `+10%` Mana Regen.
    - *Active:* **Royal Kit Skill** (Shield Slam / Arrow Rain / Frost Nova from Forge).
  - **Paladin Aurelia** *(Order of the Dawn — Milestone: Beat Wave 20 on any map)*:
    - *Passive:* When **any** allied shield breaks (any faction!), nearby allies gain `+25%` Attack Speed for `3s`.
    - *Active:* **Consecrated Banner** — drops a `6s` golden war-banner pulsing heals (`8% HP`) and shield refreshes (`10%`) every second.
- **6 Cards:** *Royal Guard* (`3`, Tank — live), *Squire Trio* (`2`, Swarm ×3), *Royal Longbow* (`3`, Ranged), *Field Cleric* (`3`, Healer), *Sun-Lance Knight* (`5`, Heavy Charge), *Arrow Rain* (`3`, Spell — live). *(Frost Nova temporarily slotted in Crownward for MVP until Pyre art arrives.)*

---

### World 2 (`★★☆☆☆`) — Orcs *(Greenskins · Starter in MVP / World 2 Unlock)*
**Theme:** Fast Swarms, Explosive Gate Siege & KO Momentum *(trademark-safe naming: "Orcs" / "Rampage")*.
- **Core Trait (`2 / 4 / 6` — Rampage, capped at 3 stacks):**
  - When an allied Orc is KO'd, nearby allies within `165px` gain `+1` **Rampage** stack for `3.5s` (max `3` stacks): **`+12% / +20% / +30%`** Move & Attack Speed per stack.
  - **`(6)` Capstone**: At max (`3`) stacks, units swell slightly with battle sparks and gain **cleave splash (`56px`) on every melee attack**.
- **Commanders:**
  - **Warboss Grimgut** *(Ironjaw Warband — Starter)*:
    - *Passive:* Heavy melee units (`orc`, `boss`) gain `+20%` splash radius & knockback.
    - *Active:* **Battle Horn** — grants ALL allied units `5s` of `+30%` Move & Attack Speed with cartoon gold sparks.
  - **Chief Tinkerspark** *(Boom-Scrap Mob — Milestone: Break 25 Enemy Gates or W2 Wave 30)*:
    - *Passive:* Every 4th card played costs **`-1` Mana** (min `1`); KO'd Goblins/Sappers emit a `1.4s` dizzy-smoke stun puff (`90px`).
    - *Active:* **Keg Barrage** — lobs 3 bouncing cartoon powder kegs onto the densest enemy cluster.
- **6 Cards *(5 animated & live!)*:** *Goblin Trio* (`2`, Swarm ×3), *Crossbow Raider* (`3`, Ranged), *Powder Sappers ×2* (`3`, Gate Siege), *Iron Brute* (`5`, Bruiser), *Siege Warlord* (`6`, Titan), *Barrel Roll* (`3`, Spell — planned).

---

### World 3 (`★★★☆☆`) — Elves *(Sylvan Glade · World 3 Unlock: Beat W2 Wave 20)*
**Theme:** Cross-River Precision, Hunter's Mark & Guaranteed Boss-Slaying Crits.
- **Core Trait (`2 / 4 / 6` — Hunter's Mark):**
  - Sylvan hits stack Marks on targets; every **3rd hit** triggers a **Guaranteed Crit** (`160% / 210% / 275%` damage with emerald/gold `CRIT!` starburst).
  - **`(6)` Capstone**: When a Crit KOs an enemy, the **Mark chains & splashes** onto 2 nearby foes automatically (solves swarm weakness!).
- **Commanders:**
  - **Warden Lyra** *(Starleaf Wardens — Gifted on Unlock)*:
    - *Passive:* All ranged units gain `+18%` attack range (sniping across the river!).
    - *Active:* **Starfall Volley** — barrages a lane zone with emerald arrows applying instant Marks.
  - **Elder Oakheart** *(Heartwood Grove — Milestone: Trigger 400 Crits or W3 Wave 30)*:
    - *Passive:* Every `12s`, a free **Sapling Sprout** spawns in the busiest lane to soak hits.
    - *Active:* **Living Canopy** — blankets a lane in golden leaves, healing allies & deflecting incoming bolts.
- **6 Cards *(planned)*:** *Bramble Sprites ×3* (`2`, Fast Mark Swarm), *Glade Sniper* (`3`, Cross-River Ranged), *Wind-Dancer* (`3`, Backline Dasher), *Stag Lancer* (`4`, River-Leaping Bruiser), *Mossback Treant* (`5`, Heavy Tank), *Hunter's Volley* (`3`, Spell).

---

### World 4 (`★★★★☆`) — Spartans *(Solar Phalanx · World 4 Unlock: Beat W3 Wave 20)*
**Theme:** Spatial Formation Links, Damage Sharing & Unstoppable Spear Pushes.
- **Core Trait (`2 / 4 / 6` — Shield Wall):**
  - Solar units within `95px` of another ally form a glowing golden **Phalanx Link**: **`+12% / +24% / +38%`** Armor & Damage.
  - **`(6)` Capstone**: Linked allies synchronize a **Phalanx Spear Thrust** every 4th hit that pierces straight through the enemy frontline.
- **Commanders:**
  - **Strategos Leos** *(Sun-Guard — Gifted on Unlock)*:
    - *Passive:* **Unbroken Line** — linked Phalanx units gain `+15%` Attack Speed, **share `30%` of incoming damage** across linked neighbors, and resist knockback.
    - *Active:* **Shield Wall Charge** — locks golden shields across allies for `3.5s` (heavy damage reduction + forward shove).
  - **Arch-Smith Solon** *(Sunforge Artificers — Milestone: W4 Wave 30 or 100k Gate Damage)*:
    - *Passive:* Siege & Keep shots deal `+25%` Gate damage and apply **Armor Shatter** (capped: `+20%` damage taken for `4s`, non-stacking).
    - *Active:* **Solar Mirror Beam** — sweeps a bright cartoon sunbeam down an entire lane.
- **6 Cards *(planned)*:** *Bronze Hoplites ×2* (`3`, Instant-Link Duo), *Javelin Peltasts ×2* (`3`, Knockback Skirmishers), *Golden Centurion* (`4`, Aura Captain), *Sun-Ram Chariot* (`5`, Crowd-Plowing Ram), *Helios Ballista* (`5`, Piercing Bolt), *Solar Flare* (`4`, Spell — Dazzle Stun).

---

### World 5 (`★★★★★`) — Wizards *(Pyre Conclave · World 5 Unlock: Beat W4 Wave 20)*
**Theme:** High-Skill **Spellfire Charge (Incant)** Spell-Weaving, Mana Refunds & Chain Ignitions.
*(100% E-rated cartoon stylized fireballs, glowing embers, and comic `BOOM!` starbursts — zero charred/realistic gore.)*
- **Core Trait (`2 / 4 / 6` — Spellfire):**
  - Conclave units orbit **3 glowing Ember Orbs**. Playing ANY Spell or Conclave card grants `+1` Charge; at `3` Charges, units unleash an **Empowered Super-Cast**!
  - **`(2)`**: Casting any Spell grants `+1` Charge & refunds `0.5` Mana.
  - **`(4)`**: Refunds `1.0` Mana + Empowered casts leave a `3s` cartoon **Ember Patch** (AoE burn).
  - **`(6)` Capstone**: **Chain Ignition** — Empowered casts hitting burning foes detonate in a comic starburst and discount your next card by **`-1` Mana**.
- **Commanders:**
  - **Archmage Ignis** *(Pyromancy — Gifted on Unlock)*:
    - *Passive:* Spells deal `+20%` damage and ignite foes briefly.
    - *Active:* **Meteor Shower** — drops 3 giant cartoon meteors onto the densest lane cluster.
  - **Chronomancer Vex** *(Combo / Tempo — Milestone: Cast 150 Spells or W5 Wave 30)*:
    - *Passive:* Playing a Spell discounts your rightmost hand card by `-1` Mana (`6s` CD).
    - *Active:* **Time Warp** — freezes enemy units & projectiles for `3s` while your Mana charges at `2×`!
- **6 Cards *(planned)*:** *Spark-Imps ×3* (`2`, Split-on-Charge Swarm), *Pyre Acolyte* (`3`, Fireball Mage), *Arcane Prism* (`3`, Charge-Battery Support), *Ember Golem* (`5`, Solar-Ring Tank), *Phoenix Construct* (`6`, River-Gliding Titan), *Comet Strike* (`4`, Spell).

---

## 3. Per-Faction Art Direction & Palette Matrix (Gemini / Imagen Guide)

All sprites share the exact core lock defined in [ANIMATION_PIPELINE.md](file:///home/nejc/crownward/docs/ANIMATION_PIPELINE.md): chunky ~2.2-head heroic chibi proportions, bold dark espresso-brown outlines, 2-tone cel shading, 3/4 side view facing **RIGHT**, `#FF00FF` pure magenta background, `1×6` walk (`128×128`) + `1×4` attack (`192×192`).

| Faction | Primary Palette | Accent / Trim | Smear & VFX Colors | Silhouette Motifs |
|---|---|---|---|---|
| **Humans** | Royal Blue, brushed steel | Warm Gold, cream cloth | White-gold slash arcs, golden shield domes | Heater shields, tabards, crested helms, plumed spears |
| **Orcs** | Olive/moss green skin, leather brown | Dark iron, bone, crimson cloth | Cream-white & amber smears, yellow fuse sparks | Spiked pauldrons, topknots, tusks, jagged axes & kegs |
| **Elves** | Forest emerald, warm bark brown | Autumn gold, silver leaf | Bright emerald-lime & pale gold streaks, floating leaves | Pointed ears, hooded cloaks, curved recurve bows, antlers |
| **Spartans** | Burnished bronze, ivory linen | Radiant sun-gold, deep crimson crest | Bright white-yellow sunbeams & spear-tip glints | Corinthian plumes, round hoplon shields, long spears |
| **Wizards** | Deep charcoal-indigo robes, copper | Glowing amber, fiery orange | Warm orange-yellow comic firebursts & glowing ember orbs | Pointed hats/hoods, floating runic crystals, brass staves |

> **Chroma-Key Safety Note:** Never use bright magenta, neon pink, or purple-pink glows on **Wizards** or **Elves** sprites/VFX — keep fire strictly warm orange/amber/yellow and magic crisp gold/cyan/emerald so `#FF00FF` keying stays spotless!
