# Crownward 2D Sprite Animation Pipeline

This document defines the standard workflow for generating, processing, and rendering smooth, punchy 2D character animations in **Crownward** (2-lane battler roguelite) so every unit, hero, boss, and villager shares one cohesive, YouTube Playables–safe pipeline.

---

## 1. Art Direction & YouTube Playables Safety Guardrails

- **Style Lock** (matching existing assets such as `unit_guard_walk.webp` and `enemy_orc_walk.webp`):
  - Hand-drawn 2D cel-shaded cartoon medieval fantasy (*Kingdom Rush* / *Clash*-style chunky ~2.2-head heroic chibi proportions).
  - Bold dark espresso-brown outlines (`2–3px` visual weight at runtime scale), vibrant 2-tone cel shading, and 3/4 side view facing **RIGHT**.
- **Faction Silhouette & Palette Clarity**:
  - **Player faction**: Vibrant Royal Blue, brushed steel, and warm gold accents.
  - **Enemy faction**: Earthy greens, crimson, dark iron, and worn leather.
  - Both factions must stay instantly readable on vertical portrait lanes at `44–64px` display height.
- **Exaggerated Cartoon Combat Feel**:
  - Prioritize bold, unmistakable silhouettes over realism: deep anticipation wind-ups, oversized cartoon weapon smear arcs, snappy squash-and-stretch, and bouncy follow-through.
- **YouTube Playables Content Safety (E-Rated Cartoon Slapstick)**:
  - Strictly **NO blood, gore, open wounds, realistic injuries, dismemberment, or lingering corpses**.
  - Express impact with comic white/gold starburst flashes, crisp geometric weapon smears, orbiting dizzy stars or frost rings for crowd control, and cartoon knockback spin-poofs (dust cloud / sparkle vanish) on defeat.

---

## 2. Per-Unit Animation Budget (2-Lane Battler Standard)

- **Standard units (2 spritesheets = 10 frames total)**:
  - `*_walk.webp`: `1 × 6` horizontal strip (`768 × 128` WebP) — march/walk cycle; **Frame 1** doubles as stationary Idle.
  - `*_attack.webp`: `1 × 4` horizontal strip (`512 × 128` WebP) — punchy exaggerated attack cycle.
- **Bosses / Commanders (optional 3rd sheet)**:
  - `*_skill.webp`: `1 × 4` horizontal strip (`512 × 128` WebP) — only if the unit has a signature ability.
- **100% Procedural states (0 extra sheets)**:
  - **Idle breathing**: Subtle `±2%` squash/stretch on Walk Frame 1.
  - **Hit reaction**: `brightness(1.8)` flash + knockback velocity impulse.
  - **Stun / Freeze**: Hue/frost tint + orbiting dizzy stars or frost ring.
  - **KO defeat**: Cartoon tumble-spin launch + scale-down fade + dust/sparkle poof.

---

## 3. Why the First 4-Frame Walk Looked Rigid

1. **Per-frame independent resizing**: Scaling each cropped frame independently to a fixed height made crouched stride frames appear larger (bigger head/torso) and upright passing frames appear smaller.
2. **Repeated stride limbs**: Without explicit viewer-relative limb cues (`NEAR` vs `FAR`), image generation often repeated the same left-forward leg pose on frames 1 and 3.
3. **Time-only stepping + uneven path segment speed**: Sampling closed paths by normalized segment index (`t * N`) caused characters to move faster on long segments and slower on short segments, making feet skate, while 4 frames alone lacked intermediate push-off/recoil motion.

---

## 4. Standard 6-Frame Alternating Walk Sheet (`1 × 6`)

- **Layout**: Single horizontal row (`1 × 6`), `16:9` generation aspect, normalized output **`768 × 128` WebP** (`6` cells of `128 × 128` each).
- **Chroma Key**: Flat solid `#FF00FF` pure magenta background with generous empty spacing between frames, NO cast ground shadow, NO ground lines, NO grid boxes, NO numbers/text, and NO magenta colors on the character.
- **Explicit NEAR vs FAR Keyframe Prompts** (character facing **RIGHT**):
  - **Frame 0 (Contact A)**: NEAR (viewer-side) leg extended forward, FAR (background-side) leg extended back, FAR arm swinging forward, NEAR arm swinging back.
  - **Frame 1 (Passing A)**: Legs passing close together directly under torso; NEAR leg slightly bent lifting off ground; arms relaxed near sides.
  - **Frame 2 (Recoil / Push-off A)**: FAR leg swinging forward in front of torso, NEAR toe pushing off behind, chest leaning slightly forward.
  - **Frame 3 (Contact B)**: **OPPOSITE** stride — FAR leg extended forward, NEAR leg extended back, **NEAR arm clearly swinging forward across front of torso**, FAR arm back.
  - **Frame 4 (Passing B)**: Legs passing close together; FAR leg slightly bent lifting off ground; arms relaxed near sides.
  - **Frame 5 (Recoil / Push-off B)**: NEAR leg swinging forward in front of torso, FAR toe pushing off behind, chest leaning slightly forward.

---

## 5. Standard 4-Frame Exaggerated Attack Sheet (`1 × 4`)

- **Layout**: Single horizontal row (`1 × 4`), `16:9` generation aspect, normalized output **`768 × 192` WebP** (`4` square cells of `192 × 192` each). Scaling is matched to the unit's `128 × 128` walk body height (`~100–101px`) using the Recovery frame, so at runtime `*_attack.webp` renders at `1.5×` (`192 / 128`) the walk `drawSize` to keep body scale identical while giving sweeping weapons and smears room to extend freely.
- **Chroma Key & Spacing**: Flat solid `#FF00FF` pure magenta background, **strictly non-overlapping vertical columns**: draw characters compactly (~35–42% of canvas height) so every frame — including sweeping weapon arcs, smear trails, and extended back boots — has a clean, full-height vertical strip of pure `#FF00FF` magenta separating it from its neighbors (zero horizontal X-overlap). NO ground shadows, NO floor lines, NO grid boxes, NO numbers/text, and NO magenta on the character or smear VFX.
- **Keyframe Breakdown** (character facing **RIGHT**):
  - **Frame 0 (Anticipation / Wind-up)**: Exaggerated coil-back — torso leans back with slight crouch squash; melee weapon hoisted high/back, bow pulled to full draw, or staff raised glowing.
  - **Frame 1 (Active Strike / Smear)**: Peak exaggerated forward lunge with **blade-leads-smear** — for melee attacks, the weapon is already swung forward/down with a **bold bright cartoon smear arc trailing *behind* the blade** from the overhead wind-up (white/gold for steel, cyan/amber for magic, snap-back bowstring for ranged), rather than staying paused at the top of the smear. Maximum silhouette contrast.
  - **Frame 2 (Impact / Follow-through)**: Weapon carried cleanly through the swing arc, front foot planted, body leaned forward into the hit.
  - **Frame 3 (Recovery)**: Springing back toward balanced combat stance so it loops smoothly into Frame 0 or transitions cleanly back into Walk.

---

## 6. Asset Generation Workflow & Copyable Prompts (Gemini Chat / Nano Banana)

- **Why single-row strips (`1 × 6`, `1 × 4`) beat multi-row grids (`4 × 4`)**: Horizontal strips keep dramatically better scale lock, facing consistency, and pose progression across frames, and feed directly into `scripts/process-spritesheets.mjs`.
- **Reference-locking workflow**: Whenever generating an `attack` sheet in Gemini chat, **always attach the unit's existing `walk` spritesheet** (for example `public/sprites/unit_guard_walk.webp`) as an image reference so proportions, helmet/armor details, palette, and line weight stay identical.

### Template A — New Unit Walk Sheet (`1 × 6`)

```text
Create a 2D game spritesheet of a single horizontal row of EXACTLY 6 evenly spaced frames (1x6 strip, 16:9 aspect ratio) showing a smooth alternating walk cycle for the following medieval fantasy character, facing RIGHT in 3/4 side view:

CHARACTER: [UNIT_DESCRIPTION]

ART STYLE:
- Hand-drawn 2D cel-shaded cartoon medieval fantasy (chunky ~2.2-head heroic chibi proportions, Kingdom Rush / Clash style).
- Bold dark espresso-brown outlines, vibrant 2-tone cel shading, readable at small mobile size.
- Keep exact same height, head size, armor, weapon, and colors across ALL 6 frames.
- E-rated cartoon style: clean, stylized, NO blood or gore.

STRICT BACKGROUND & LAYOUT RULES:
- Flat solid pure magenta (#FF00FF) chroma-key background.
- Generous empty magenta gap between every frame so silhouettes never touch or overlap.
- NO ground shadows, NO floor line, NO grid lines, NO borders, NO text, NO numbers.
- NO magenta/pink colors anywhere on the character.

EXACT 6 FRAMES (left to right, facing RIGHT, alternate legs & arms clearly):
1. Contact A: NEAR (viewer-side) leg forward, FAR (background-side) leg back, FAR arm forward, NEAR arm back.
2. Passing A: Legs passing close together directly under torso; NEAR leg slightly bent lifting off; arms near sides.
3. Recoil A: FAR leg swinging forward, NEAR toe pushing off behind, chest leaning slightly forward.
4. Contact B: OPPOSITE stride — FAR leg forward, NEAR leg back, NEAR arm clearly swinging forward across torso, FAR arm back.
5. Passing B: Legs passing close together; FAR leg slightly bent lifting off; arms near sides.
6. Recoil B: NEAR leg swinging forward, FAR toe pushing off behind, chest leaning slightly forward.
```

### Template B — Reference-Locked Attack Sheet (`1 × 4`)

*(Attach the unit's existing `*_walk.webp` spritesheet in Gemini chat before sending.)*

```text
Using the attached character spritesheet as the exact design reference, create a 2D game attack spritesheet containing a single horizontal row of EXACTLY 4 evenly spaced frames (1x4 strip, 16:9 aspect ratio), facing RIGHT in 3/4 side view.

CHARACTER: [UNIT_NAME] — match the EXACT proportions, helmet/face, armor, weapon, colors, and bold dark espresso-brown outlines from the attached reference.
ACTION: [ACTION_DESCRIPTION]
SMEAR VFX: [SMEAR_STYLE]

STYLE & SAFETY:
- Exaggerated, punchy, bouncy cartoon animation with big anticipation and snappy follow-through.
- E-rated slapstick cartoon combat: crisp geometric weapon smears and bright comic flashes only. Strictly NO blood, NO gore, NO wounds.
- Keep the exact same character scale and foot baseline across ALL 4 frames.

STRICT BACKGROUND & LAYOUT RULES:
- Flat solid pure magenta (#FF00FF) chroma-key background.
- Draw characters compactly (~35–40% of image height) with wide left/right margins and wide spacing between all 4 frames.
- ZERO horizontal X-overlap: every frame — including sweeping weapon tips, smear arcs, and extended back boots — must stay inside its own strictly separate vertical column, with a clear full-height vertical strip of solid #FF00FF magenta from top to bottom between every adjacent frame.
- NO ground shadows, NO floor lines, NO grid boxes, NO text, NO numbers.
- NO magenta/pink anywhere on the character or smear effects.

EXACT 4 FRAMES (left to right, facing RIGHT):
1. Anticipation / Wind-up: Exaggerated coil-back, torso leaning back with slight crouch squash, weapon pulled high/back (or bow fully drawn / staff raised glowing).
2. Active Strike / Smear: Peak exaggerated forward lunge with the weapon already swung forward/downward into the strike and a bold bright cartoon smear arc trailing BEHIND the moving blade/weapon (or bowstring snapped forward / magic burst released) for maximum silhouette readability.
3. Impact / Follow-through: Weapon carried cleanly through the end of the swing/release, front foot planted firmly, body leaned forward into the hit.
4. Recovery: Springing back toward a balanced combat stance, ready to loop smoothly into Frame 1 or return to walk.
```

---

## 7. Sheet Processing Rules (`scripts/process-spritesheets.mjs`)

- Strip solid `#FF00FF` background via corner-seeded BFS flood-fill + interior pure-magenta hole clearing + 2px edge despill.
- Detect the `N` horizontal frame columns via X-axis opacity projection (with `--frames=6` or `_walk6_` auto-detection).
- **Single Uniform Sheet-Wide Scale Factor**:
  Compute `maxFw` and `maxFh` across *all* detected frames on the sheet, then compute ONE shared scale:
  ```js
  const scale = Math.min(102 / maxFh, 108 / maxFw);
  ```
  Apply that identical `scale` to every frame so head and torso proportions never pop or shrink mid-stride.
- **Bottom-Center Foot Anchor**:
  Place every frame inside its `128 × 128` cell centered horizontally (`left = cellX + round((128 - rw) / 2)`) with feet anchored consistently near the bottom (`top = 128 - 6 - rh`).
- **Implemented 2-Lane Action Sheet Support (`_attackN_sheet` / `_skillN_sheet`)**:
  - Automatically detects `_(walk|attack|skill)(\d+)_sheet` filenames, outputting `*_walk.webp` (`128 × 128` cells) or `*_attack.webp` / `*_skill.webp` (`192 × 192` square cells).
  - Uses **2D connected-component masked extraction** (4-neighbor BFS on opaque pixels, top `N` largest roots sorted left-to-right, smaller detached smear sparks assigned to the nearest root by Euclidean distance) so diagonal overhangs never bleed between frames even when X-ranges overlap.
  - Scales action sheets by matching the Recovery frame (last frame) height to the median opaque height of the unit's existing `*_walk.webp` (`~100–101px`), clamped to fit inside `192 × 192`.
  - Anchors every action frame horizontally by its **lower-body/feet centroid** (bottom 25% of reference body height) centered at `x = 96px` inside its `192 × 192` cell, and vertically on a shared baseline (`y = 184px`), preventing horizontal jitter/flicker during wide swings.
  - Softly neutralizes faint pink/lavender fringe on pale smear borders within 2px of removed magenta without eating opaque yellow/white core pixels.

---

## 8. Runtime Rendering & Procedural Combat Juice (`src/game/animator.ts` & Lane Engine)

- **Arc-Length Path Sampling (`samplePathAtDistance`)**: Move characters at constant world-pixel speed (`px/sec`) along closed or open paths so stride velocity never warps on varying segment lengths.
- **Distance-Synced Gait (`advanceWalkState`)**: Advance animation cycle phase (`0..1`) proportionally to actual distance moved (`phase += distMoved / pixelsPerCycle`), preventing foot skating.
- **Walk Secondary Motion (`drawAnimatedWalkSprite`)**:
  - Subtle 2-step vertical walk bounce (`|sin(phase * 2π)| * 2.2px`).
  - Gentle torso lean/sway (`sin(phase * 2π) * 0.035 rad`).
  - Subtle contact squash/stretch (`±2%`) and matching ground-shadow breathing.
  - Flip horizontally (`scale(-1, 1)`) whenever `dirX < 0`.
- **2-Lane Combat Juice Rules**:
  - **Non-linear attack frame timing**: Snappy hold on Frame 0 (Wind-up) → brief crisp flash on Frame 1 (Strike/Smear) + subtle micro-hitstop on heavy hits → clean Follow-through (Frame 2) and Recovery (Frame 3).
  - **Procedural lunge & impact**: Forward lunge offset toward the target, recoil spring back to stance, and brief `brightness(1.8)` hit-flash on damaged targets.
  - **Soft-body mass separation & knockback**: Give units a `radius` and `mass` so swarms fan out organically around tanks, heavy units shove lighter foes back, and AoE/heavy hits apply knockback velocity impulses.
  - **Cartoon KO pop**: Instead of instantly deleting defeated units, launch the sprite upward/backward with a quick spin, scale-down fade, and puff of cartoon dust/sparkles (zero lingering corpses, zero gore).
