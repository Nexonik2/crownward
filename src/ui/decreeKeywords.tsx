import React from 'react';
import { GameIcon, GameIconId } from './GameIcon';

export type DecreeKeywordCategory =
  | 'stat'
  | 'offense'
  | 'defense'
  | 'tempo'
  | 'entity'
  | 'faction_crownward'
  | 'faction_sylvan'
  | 'faction_solar'
  | 'faction_orcs'
  | 'faction_pyre';

export const DECREE_KEYWORD_COLORS: Record<DecreeKeywordCategory, string> = {
  stat: '#fde047',
  offense: '#ff8a65',
  defense: '#4ade80',
  tempo: '#38bdf8',
  entity: '#cbd5e1',
  faction_crownward: '#6ec0ff',
  faction_sylvan: '#4ee5ad',
  faction_solar: '#ffd066',
  faction_orcs: '#e6765f',
  faction_pyre: '#c8a6ff',
};

export interface DecreeToken {
  text: string;
  category: DecreeKeywordCategory | null;
}

interface PhraseSpec {
  phrase: string;
  category: DecreeKeywordCategory;
}

// Ordered longest-first at runtime so multi-word phrases always beat single words
// (e.g. "knockback resistance" -> defense before "knockback" -> offense;
// "Enemy Wave Gate" / "Enemy Gate" -> entity before "Gate";
// "Royal Keep" -> defense, "Royal Frenzy" -> tempo, "Royal Shield" -> faction_crownward;
// "blast radius" -> tempo before "radius"; "Siege Champions" before "Champions").
const PHRASE_SPECS: PhraseSpec[] = [
  // Faction: Humans (Crownward — Sky Blue #6ec0ff)
  { phrase: 'Clerics & Shrines', category: 'faction_crownward' },
  { phrase: 'Royal Shields', category: 'faction_crownward' },
  { phrase: 'Royal Shield', category: 'faction_crownward' },
  { phrase: 'Royal Guards', category: 'faction_crownward' },
  { phrase: 'Human Melee', category: 'faction_crownward' },
  { phrase: 'Sun Knights', category: 'faction_crownward' },
  { phrase: 'Crownward', category: 'faction_crownward' },
  { phrase: 'Squires', category: 'faction_crownward' },
  { phrase: 'Clerics', category: 'faction_crownward' },
  { phrase: 'Shrines', category: 'faction_crownward' },
  { phrase: 'Humans', category: 'faction_crownward' },
  { phrase: 'Human', category: 'faction_crownward' },
  { phrase: 'Guards', category: 'faction_crownward' },

  // Faction: Elves (Sylvan — Emerald #4ee5ad)
  { phrase: "Hunter's Marks", category: 'faction_sylvan' },
  { phrase: 'Hunter’s Marks', category: 'faction_sylvan' },
  { phrase: "Hunter's Mark", category: 'faction_sylvan' },
  { phrase: 'Hunter’s Mark', category: 'faction_sylvan' },
  { phrase: 'Sylvan', category: 'faction_sylvan' },
  { phrase: 'Elves', category: 'faction_sylvan' },

  // Faction: Spartans (Solar — Sun Gold #ffd066)
  { phrase: 'Linked Spartans', category: 'faction_solar' },
  { phrase: 'Shield-Wall Linked', category: 'faction_solar' },
  { phrase: 'Spartan Siege', category: 'faction_solar' },
  { phrase: 'Shield Wall', category: 'faction_solar' },
  { phrase: 'Ballistas', category: 'faction_solar' },
  { phrase: 'Spartans', category: 'faction_solar' },
  { phrase: 'Chariots', category: 'faction_solar' },
  { phrase: 'Spartan', category: 'faction_solar' },
  { phrase: 'Turrets', category: 'faction_solar' },

  // Faction: Orcs (War-Iron Rust #e6765f)
  { phrase: 'Brutes & Champions', category: 'faction_orcs' },
  { phrase: 'Goblins & Sappers', category: 'faction_orcs' },
  { phrase: 'Crossbow Rangers', category: 'faction_orcs' },
  { phrase: 'Powder Sappers', category: 'faction_orcs' },
  { phrase: 'Goblin Raiders', category: 'faction_orcs' },
  { phrase: 'Goblin Raider', category: 'faction_orcs' },
  { phrase: 'Powder Sapper', category: 'faction_orcs' },
  { phrase: 'Rampage Stacks', category: 'faction_orcs' },
  { phrase: 'Rampage Hit', category: 'faction_orcs' },
  { phrase: 'Rampage', category: 'faction_orcs' },
  { phrase: 'Sappers', category: 'faction_orcs' },
  { phrase: 'Brutes', category: 'faction_orcs' },
  { phrase: 'Orcs', category: 'faction_orcs' },

  // Faction: Wizards (Pyre — Arcane Violet #c8a6ff)
  { phrase: 'Spellfire', category: 'faction_pyre' },
  { phrase: 'Wizards', category: 'faction_pyre' },

  // Defense (Emerald Green)
  { phrase: 'Knockback Resistance', category: 'defense' },
  { phrase: 'knockback resistance', category: 'defense' },
  { phrase: 'Damage Shared', category: 'defense' },
  { phrase: 'Frost Shield', category: 'defense' },
  { phrase: 'Break Armor', category: 'defense' },
  { phrase: 'Royal Aegis', category: 'defense' },
  { phrase: 'Royal Forge', category: 'defense' },
  { phrase: 'Royal Keep', category: 'defense' },
  { phrase: 'Max HP', category: 'defense' },
  { phrase: 'HP', category: 'defense' },
  { phrase: 'Armor', category: 'defense' },
  { phrase: 'armor', category: 'defense' },
  { phrase: 'Freezing', category: 'defense' },
  { phrase: 'freezing', category: 'defense' },
  { phrase: 'Freeze', category: 'defense' },
  { phrase: 'Slowing', category: 'defense' },
  { phrase: 'slowing', category: 'defense' },
  { phrase: 'Slow', category: 'defense' },
  { phrase: 'Shield', category: 'defense' },
  { phrase: 'shield', category: 'defense' },
  { phrase: 'shields', category: 'defense' },
  { phrase: 'Healing', category: 'defense' },
  { phrase: 'healing', category: 'defense' },
  { phrase: 'healed', category: 'defense' },
  { phrase: 'Heals', category: 'defense' },
  { phrase: 'Heal', category: 'defense' },
  { phrase: 'heal', category: 'defense' },
  { phrase: 'repairs', category: 'defense' },
  { phrase: 'repair', category: 'defense' },
  { phrase: 'Immune', category: 'defense' },
  { phrase: 'Root', category: 'defense' },
  { phrase: 'Chills', category: 'defense' },
  { phrase: 'chills', category: 'defense' },

  // Offense (Coral-Orange)
  { phrase: 'AoE Splash Damage', category: 'offense' },
  { phrase: 'splash shockwave', category: 'offense' },
  { phrase: 'Piercing Bolt', category: 'offense' },
  { phrase: 'piercing bolt', category: 'offense' },
  { phrase: 'Shatter Armor', category: 'offense' },
  { phrase: 'shatter armor', category: 'offense' },
  { phrase: 'Solar Mirror Beam', category: 'offense' },
  { phrase: 'Starfall Volley', category: 'offense' },
  { phrase: 'Meteor Shower', category: 'offense' },
  { phrase: 'Splash Radius', category: 'offense' },
  { phrase: 'Ember Patches', category: 'offense' },
  { phrase: 'Burning Enemies', category: 'offense' },
  { phrase: 'burning enemies', category: 'offense' },
  { phrase: 'Siege Volley', category: 'offense' },
  { phrase: 'Powder Kegs', category: 'offense' },
  { phrase: 'powder kegs', category: 'offense' },
  { phrase: 'Powder Keg', category: 'offense' },
  { phrase: 'powder keg', category: 'offense' },
  { phrase: 'splash damage', category: 'offense' },
  { phrase: 'Shattered', category: 'offense' },
  { phrase: 'burning', category: 'offense' },
  { phrase: 'Burn', category: 'offense' },
  { phrase: 'Attack Damage', category: 'offense' },
  { phrase: 'attack damage', category: 'offense' },
  { phrase: 'melee damage', category: 'offense' },
  { phrase: 'blast damage', category: 'offense' },
  { phrase: 'Spell Damage', category: 'offense' },
  { phrase: 'spell damage', category: 'offense' },
  { phrase: 'Damage Taken', category: 'offense' },
  { phrase: 'Ember damage', category: 'offense' },
  { phrase: 'Gate damage', category: 'offense' },
  { phrase: 'AoE Damage', category: 'offense' },
  { phrase: 'AoE damage', category: 'offense' },
  { phrase: 'Ember Charge', category: 'offense' },
  { phrase: 'Arrow Rain', category: 'offense' },
  { phrase: 'Frost Nova', category: 'offense' },
  { phrase: 'Ember AoE', category: 'offense' },
  { phrase: 'knock back', category: 'offense' },
  { phrase: 'Knockback', category: 'offense' },
  { phrase: 'knockback', category: 'offense' },
  { phrase: 'detonates', category: 'offense' },
  { phrase: 'Piercing', category: 'offense' },
  { phrase: 'piercing', category: 'offense' },
  { phrase: 'Damage', category: 'offense' },
  { phrase: 'damage', category: 'offense' },
  { phrase: 'Ignite', category: 'offense' },
  { phrase: 'ignite', category: 'offense' },
  { phrase: 'Cleave', category: 'offense' },
  { phrase: 'cleave', category: 'offense' },
  { phrase: 'splash', category: 'offense' },
  { phrase: 'Thorns', category: 'offense' },
  { phrase: 'thorns', category: 'offense' },
  { phrase: 'Bolts', category: 'offense' },
  { phrase: 'bolts', category: 'offense' },
  { phrase: 'Ember', category: 'offense' },
  { phrase: 'shove', category: 'offense' },
  { phrase: 'crits', category: 'offense' },
  { phrase: 'Crit', category: 'offense' },
  { phrase: 'CRIT', category: 'offense' },
  { phrase: 'Marks', category: 'offense' },
  { phrase: 'Mark', category: 'offense' },
  { phrase: 'Stun', category: 'offense' },
  { phrase: 'stun', category: 'offense' },

  // Tempo (Sky Cyan)
  { phrase: 'Mana Regen Speed', category: 'tempo' },
  { phrase: 'Royal Frenzy', category: 'tempo' },
  { phrase: 'Attack Speed', category: 'tempo' },
  { phrase: 'attack speed', category: 'tempo' },
  { phrase: 'Attack Range', category: 'tempo' },
  { phrase: 'blast radius', category: 'tempo' },
  { phrase: 'Regen Speed', category: 'tempo' },
  { phrase: 'Pulse Speed', category: 'tempo' },
  { phrase: 'Mana Regen', category: 'tempo' },
  { phrase: 'Move Speed', category: 'tempo' },
  { phrase: 'move speed', category: 'tempo' },
  { phrase: 'unit speed', category: 'tempo' },
  { phrase: 'Regenerate', category: 'tempo' },
  { phrase: 'regenerate', category: 'tempo' },
  { phrase: 'Cooldown', category: 'tempo' },
  { phrase: 'cooldown', category: 'tempo' },
  { phrase: 'Discount', category: 'tempo' },
  { phrase: 'discount', category: 'tempo' },
  { phrase: 'Lifetime', category: 'tempo' },
  { phrase: 'lifetime', category: 'tempo' },
  { phrase: 'faster', category: 'tempo' },
  { phrase: 'Radius', category: 'tempo' },
  { phrase: 'radius', category: 'tempo' },
  { phrase: 'Speed', category: 'tempo' },
  { phrase: 'speed', category: 'tempo' },
  { phrase: 'Haste', category: 'tempo' },
  { phrase: 'pulse', category: 'tempo' },
  { phrase: 'Hero Skill', category: 'tempo' },
  { phrase: 'Range', category: 'tempo' },
  { phrase: 'range', category: 'tempo' },
  { phrase: 'Mana', category: 'tempo' },

  // Entity (Warm Silver #cbd5e1)
  { phrase: 'Rightmost Hand Card', category: 'entity' },
  { phrase: 'rightmost hand card', category: 'entity' },
  { phrase: 'Wave & Boss Chests', category: 'entity' },
  { phrase: 'Guards & Champions', category: 'entity' },
  { phrase: 'Deployed Buildings', category: 'entity' },
  { phrase: 'Allied Buildings', category: 'entity' },
  { phrase: 'Marked Enemies', category: 'entity' },
  { phrase: 'Consecrated Banner', category: 'entity' },
  { phrase: 'Commander Skills', category: 'entity' },
  { phrase: 'Boss War Chests', category: 'entity' },
  { phrase: 'Castle resources', category: 'entity' },
  { phrase: 'Enemy Wave Gate', category: 'entity' },
  { phrase: 'Siege Champions', category: 'entity' },
  { phrase: 'All Your Units', category: 'entity' },
  { phrase: 'Allied Shields', category: 'entity' },
  { phrase: 'Nearby Enemies', category: 'entity' },
  { phrase: 'nearby enemies', category: 'entity' },
  { phrase: 'Sniper Towers', category: 'entity' },
  { phrase: 'King / Queen', category: 'entity' },
  { phrase: 'Nearby Allies', category: 'entity' },
  { phrase: 'nearby allies', category: 'entity' },
  { phrase: 'Living Canopy', category: 'entity' },
  { phrase: 'Gate-Breaker', category: 'entity' },
  { phrase: 'player units', category: 'entity' },
  { phrase: 'Ranged Units', category: 'entity' },
  { phrase: 'Ranged units', category: 'entity' },
  { phrase: 'Ranged cards', category: 'entity' },
  { phrase: 'Allied Units', category: 'entity' },
  { phrase: 'Brutes & Gates', category: 'entity' },
  { phrase: 'Forge Weapon', category: 'entity' },
  { phrase: 'Heavy Units', category: 'entity' },
  { phrase: 'Heavy units', category: 'entity' },
  { phrase: 'Melee Units', category: 'entity' },
  { phrase: 'Swarm Cards', category: 'entity' },
  { phrase: 'Swarm cards', category: 'entity' },
  { phrase: 'Swarm unit', category: 'entity' },
  { phrase: 'Castle Loot', category: 'entity' },
  { phrase: 'Barrel Roll', category: 'entity' },
  { phrase: 'Sapling Tank', category: 'entity' },
  { phrase: 'Battle Horn', category: 'entity' },
  { phrase: 'Break Loot', category: 'entity' },
  { phrase: 'Enemy Gate', category: 'entity' },
  { phrase: 'Your Units', category: 'entity' },
  { phrase: 'Enemy Pack', category: 'entity' },
  { phrase: 'enemy pack', category: 'entity' },
  { phrase: 'Time Warp', category: 'entity' },
  { phrase: 'Buildings', category: 'entity' },
  { phrase: 'Champions', category: 'entity' },
  { phrase: 'Strikers', category: 'entity' },
  { phrase: 'Striker', category: 'entity' },
  { phrase: 'Support', category: 'entity' },
  { phrase: 'Enemies', category: 'entity' },
  { phrase: 'enemies', category: 'entity' },
  { phrase: 'Bosses', category: 'entity' },
  { phrase: 'Ranged', category: 'entity' },
  { phrase: 'Swarm', category: 'entity' },
  { phrase: 'Tanks', category: 'entity' },
  { phrase: 'Tank', category: 'entity' },
  { phrase: 'Spells', category: 'entity' },
  { phrase: 'Skills', category: 'entity' },
  { phrase: 'Allies', category: 'entity' },
  { phrase: 'allies', category: 'entity' },
  { phrase: 'ally', category: 'entity' },
  { phrase: 'Gates', category: 'entity' },
  { phrase: 'Spell', category: 'entity' },
];

const PHRASE_CATEGORY_MAP = new Map<string, DecreeKeywordCategory>();
for (const spec of PHRASE_SPECS) {
  PHRASE_CATEGORY_MAP.set(spec.phrase, spec.category);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SORTED_PHRASES = [...PHRASE_SPECS]
  .sort((a, b) => b.phrase.length - a.phrase.length)
  .map((s) => escapeRegExp(s.phrase));

// Stat patterns match explicit modifiers, percentages, durations, ranges, thresholds,
// ordinals, explicit multi-unit counts, and explicit '1 Mana' / '1 Mark' / '1 allied'
// while never matching a bare standalone '1'.
const STAT_PATTERNS = [
  '\\(\\d+(?:\\/\\d+)+\\)',
  '×\\d+\\+?',
  '\\d+×',
  '[+-]\\d+(?:\\.\\d+)?%',
  '\\d+(?:\\.\\d+)?%',
  '[+-]?\\d+(?:\\.\\d+)?s\\b',
  '\\d+px\\b',
  '\\d+\\+',
  '\\b\\d+-Charge\\b',
  '\\b\\d+(?:st|nd|rd|th)\\b',
  '\\b\\d+\\s+[Cc]ards?\\b',
  '\\b\\d+\\.\\d+\\s+Mana\\b',
  '\\b1\\s+(?:Mana|Mark|Ember Charge)\\b',
  '[+-]\\d+\\.\\d+\\b',
  '\\b\\d+\\.\\d+\\b',
  '[+-]\\d+\\b',
  '\\b1(?=\\s+[Aa]llied\\b)',
  '\\b(?:1\\d+|[2-9]\\d*)\\b',
];

const PHRASE_GROUP = SORTED_PHRASES.map((p) => `(?<![A-Za-z0-9])${p}(?![A-Za-z0-9])`).join('|');
const STAT_GROUP = STAT_PATTERNS.join('|');
const TOKEN_REGEX = new RegExp(`(${STAT_GROUP})|(${PHRASE_GROUP})`, 'g');

export function tokenizeDecreeDesc(text: string): DecreeToken[] {
  if (!text) return [];
  const tokens: DecreeToken[] = [];
  let lastIdx = 0;
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ text: text.slice(lastIdx, match.index), category: null });
    }
    const matched = match[0];
    const category: DecreeKeywordCategory = match[1]
      ? 'stat'
      : PHRASE_CATEGORY_MAP.get(matched) ?? 'entity';
    tokens.push({ text: matched, category });
    lastIdx = match.index + matched.length;
  }

  if (lastIdx < text.length) {
    tokens.push({ text: text.slice(lastIdx), category: null });
  }
  return tokens;
}

const ROLE_PHRASE_ICON_MAP: Record<string, GameIconId> = {
  Tanks: 'shield',
  Tank: 'shield',
  Swarm: 'paw',
  'Swarm Cards': 'paw',
  'Swarm cards': 'paw',
  'Swarm unit': 'paw',
  Ranged: 'bow',
  'Ranged Units': 'bow',
  'Ranged units': 'bow',
  'Ranged cards': 'bow',
  Strikers: 'bolt',
  Striker: 'bolt',
  Support: 'heal_gold',
  Heals: 'heal_gold',
  Buildings: 'keep',
  'Allied Buildings': 'keep',
  'Deployed Buildings': 'keep',
};

export function renderHighlightedDecreeDesc(text: string): React.ReactNode {
  const tokens = tokenizeDecreeDesc(text);
  if (tokens.length === 0) return text;
  return tokens.map((tok, i) => {
    if (!tok.category) return tok.text;
    const roleIcon = ROLE_PHRASE_ICON_MAP[tok.text];
    return (
      <strong
        key={i}
        className={`decree-kw decree-kw-${tok.category}`}
        style={{ color: DECREE_KEYWORD_COLORS[tok.category], fontWeight: 800 }}
      >
        {roleIcon && (
          <GameIcon id={roleIcon} size={13} className="decree-role-icon" />
        )}
        {tok.text}
      </strong>
    );
  });
}
