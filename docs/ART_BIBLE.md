# Crownward — Visual Art Bible (Locked Style Guide)

> **Scope:** Applies to **all in-game raster artwork** (battle arenas, Citadel Hub backdrop, Citadel & battle buildings, enemy gates, units, Monarchs, NPCs, props, and portraits). **HUD layout/chrome** (CSS panels, buttons, inline SVG UI glyphs) is excluded.

---

## 1. Single-Pipeline Rule (Hard Guardrail)
- **Use Nano Banana (`image-generator`) for all in-game sprites and environments.**
- **Do NOT hand-code SVG `<polygon>`/`<path>` generators for buildings, walls, props, units, or NPCs.** Coded SVG primitives (`scripts/vector-town/`, `scripts/vector-units/`) are officially retired because they create stiff geometric silhouettes that clash with painted arenas, gates, Battle Keeps, trees, and portraits.
- **Where comedy lives:** Pair rich hand-drawn Nano Banana art with **exaggerated goofy slapstick animation** in `src/game/animator.ts` (squash-and-stretch, high-bounce walk cycles, oversized anticipation windups, knockback recoil, hitstop, and comic starbursts).

---

## 2. Crownward House Style ("Bold-Ink Hand-Drawn Cel-Shaded Cartoon Fantasy")
Reference benchmark already live in-game: `battle_keep_lv1..5.webp`, `bg_elven_greatwood.webp`..`bg_wizard_ember_spire.webp`, `gate_*`, `prop_tree.webp`, `cmd_*`, and `icon_*.webp`.

- **Linework:** Crisp, confident warm dark-brown ink outlines (`#22150f`), slightly tapered hand-drawn feel (never sterile uniform 1px CAD lines).
- **Shading & Color:** 2–3 step cel-shading blended with warm painterly daylight texture; vibrant, saturated, readable fantasy palette (Kingdom Rush / Clash Royale storybook charm).
- **Lighting & Camera:** Consistent `~32°` 3/4 top-down pitch, warm top-left sunlight, soft grounded ambient contact shadow underneath bases/feet.
- **Content Rating (YouTube Playables E-Rated):** Whimsical slapstick fantasy ONLY — **zero skulls, blood, gore, wounds, bones, or realistic burning/destruction**.
- **Chroma-Key Invariant:** Solid flat `#FF00FF` background for all cut-out sprites — **never use magenta, pink, or purple** inside unit, building, prop, gate, or icon palettes.

### Master Nano Banana Prompt Templates
- **Buildings & Props:**
  > `Hand-drawn 2D cel-shaded cartoon fantasy game asset (Kingdom Rush / Clash Royale style), 3/4 top-down view (~32 degree camera angle), bold warm dark-brown ink outlines (#22150f), crisp 2-3 step painterly cel-shading, warm top-left daylight, rich readable silhouette with oversized iconic props, E-rated charming storybook tone (no skulls, no gore), centered full object with generous margin on a completely flat solid #FF00FF magenta background, zero magenta pink or purple anywhere on the object, no text, no drop shadow outside base.`
- **Units & Town NPCs (6-frame walk / 4-frame attack horizontal strip):**
  > `Hand-drawn 2D cel-shaded cartoon fantasy game sprite sheet (Kingdom Rush / expressive cartoon chibi-caricature proportions), bold warm dark-brown ink outlines (#22150f), vibrant cel-shading, exaggerated comedic slapstick poses, consistent character scale and baseline across frames, E-rated friendly tone (no skulls or gore), flat solid #FF00FF magenta background, zero magenta pink or purple in character palette.`
  - **Armored Helm Rule:** Heavy armored units (`unit_guard`, `unit_knight`, `enemy_boss`) must wear **fully enclosed stylized metal helmets** (knight visors / great-helm / horned iron T-visor — no exposed goofy faces or black eye-slit rectangles).
- **Terrains & Hub Backdrops (`2380×1340` widescreen with `840×1320` portrait center):**
  > `Hand-drawn 2D cel-shaded cartoon fantasy top-down game map, warm sunlit storybook illustration (Kingdom Rush / Clash Royale aesthetic), soft painterly grass and winding cobblestone paths, crisp dark-brown ink accents on stones and foliage, lush cohesive transitions with zero floating props, clean unobstructed gameplay/building plots matching wireframe layout, E-rated cheerful palette.`

---

## 3. Core Citadel Buildings — Silhouette & Readability Spec (`6 × 5` Tiers)
Every building must be distinguishable in `< 0.5s` at mobile portrait scale (`430×860`) **without reading its text label**, even at Lv.1, scaling majestically from humble Lv.1 to grand Lv.5:

| Building | Signature Color | Unmistakable Lv.1 Silhouette & Oversized Prop | Lv.1 → Lv.5 Progression |
| :--- | :--- | :--- | :--- |
| **Royal Keep** | Royal Blue & Cream Stone | Stone bastion with royal-blue pitched roof, battlements, arched oak gate (matches `battle_keep_lv1..5`) | Watchtower → Twin-Turret Bastion → Castle Keep → Royal Fortress → Grand Golden-Spire Citadel |
| **Royal Forge** | Crimson / Iron & Glowing Orange | Open stone hearth with **glowing orange chimney furnace** + **giant black anvil** out front | Timber-hooded smithy → Brick forge → Iron foundry → Double-chimney armory → Runefire Master Forge |
| **Masons' Guild** | Warm Ochre & Pale Limestone | Limestone workshop with **tall wooden crane boom** hoisting a white stone block + stacked cut masonry | Stonecutter shed + crane → Quarry crane yard → Arched guildhall → Marble mason bastion → Grand Architect Hall |
| **War College** | Scarlet Banner & Warm Oak | Fortified barracks with **crossed-swords shield crest** + fenced sparring yard & **straw training dummy** | Training barracks + dummy → Guardhouse + weapon rack → Knight academy → Bannered war hall → Royal Champion Citadel |
| **Royal Treasury** | Emerald & Bright Gold | **Domed stone vault** with heavy gold-banded iron door + **overflowing gold coin chests/barrels** | Stone strongbox vault → Coin-domed mint → Gilded bank house → Twin-pillar treasury → Grand Golden Dome Vault |
| **Arcane Spire** | Indigo / Teal & Glowing Cyan | Tall slender wizard tower with a **floating glowing cyan crystal** hovering above the pointed roof | Stone rune pedestal + crystal → Apprentice spire → Star-ring observatory → Twin-ring arcane tower → Grand Astral Spire |

**5 Faction Halls (`bldg_*.webp` — shared with deployable battle buildings):**
- Restore and verify consistency against the locked style from existing Nano Banana raw backups (`raw-spritesheets/static/bldg_{human_shrine,orc_hut,elf_watchtower,spartan_turret,wiz_manawell}.jpg`), re-generating only any sheet whose line weight or perspective drifts from the House Style.

---

## 4. Portrait-First Painted Citadel Hub (`bg_citadel_hub.webp`)
Replace Canvas2D straight hub-and-spokes roads, floating oval stone plinths (`prop_monument_plinth.webp`), and scattered coded SVG wall stubs (`prop_town_*`) with **one seamless Nano Banana painted Citadel Town map** (`2380×1340` widescreen with `840×1320` portrait center, generated via `wireframe → portrait → widescreen outpaint`):

- **Safe Framing (`430×860` portrait & `1280×900` desktop):** Reserve top HUD clearance (`y < 145`) and bottom nav/drawer clearance (`y > 1130`), keeping all 11 interactive pads clearly tappable (`>= 48 CSS px`) inside the portrait center while lush village rooftops, pine/oak groves, garden terraces, and stone battlements fill the widescreen side wings.
- **Terraced Town Layout (No Stiff Wagon-Wheel):**
  - **North Crown Terrace:** **Royal Keep** prominent at top-center on an elevated stone terrace, flanked organically on the upper wings by **Arcane Spire** (upper-left crystal ledge) and **Royal Forge** (upper-right smithy terrace).
  - **Mid-Town Cobblestone Square:** Winding cobblestone boulevard curving down from the Keep gate to **War College** (mid-left), **Masons' Guild** (mid-right), and **Royal Treasury** (lower-right / mid-lower square), with each building resting squarely on its **own painted cobblestone pad whose entrance path meets its front door**.
  - **Connected Faction Hall Promenade (5 Alcoves — Zero Floating Stones):** All 5 Faction Halls (**Humans, Orcs, Elves, Spartans, Wizards**) sit on **built-in cobblestone courtyard pads already connected to the town paths**. Locked pads show a tasteful painted stone banner-socket / signpost seamlessly integrated into the map; unlocked pads display the Nano Banana Faction Hall sprite cleanly grounded on the pad.
- **Town Villagers (`npc_villager_a_walk`, `npc_villager_b_walk`):** Walk strictly along the painted curved cobblestone boulevard waypoints, matching the locked Nano Banana bold-ink cartoon style.

---

## 5. Unit & NPC Unification Plan
1. Retire `scripts/vector-units/`, `scripts/vector-town/`, `scripts/generate-pilot-vector-sprites.mjs`, `scripts/generate-vector-town.mjs`, and coded SVG `prop_town_*` / `prop_monument_plinth` assets.
2. Restore solid Nano Banana backups from `raw-spritesheets/` (`unit_squire`, `unit_cleric`, `enemy_goblin`, `enemy_archer`, `enemy_sapper`, `enemy_orc`) and verify/polish visual cohesion alongside the 15 Elves/Spartans/Wizards units and 2 town NPCs (`npc_villager_a`, `npc_villager_b`).
3. Regenerate armored units (`unit_guard`, `unit_knight`, `enemy_boss`) via Nano Banana in the locked Bold-Ink Cel-Shaded Cartoon Fantasy style with **fully enclosed metal helmets** and exaggerated slapstick walk/attack poses.
