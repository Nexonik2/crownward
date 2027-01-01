import { BIOME_ENEMY_PROFILES, CARD_DEFS, EnemyType } from './data';
import { ExpeditionId, SaveDataV1, STARTER_CARDS } from './saveSchema';

export interface ArenaOutlineSpec {
  spriteKey: string;
  team: 'player' | 'enemy';
  frameCount?: number;
}

export function collectArenaOutlineSpecs(
  expeditionId: ExpeditionId,
  save: SaveDataV1
): ArenaOutlineSpec[] {
  const specs: ArenaOutlineSpec[] = [];
  const seen = new Set<string>();
  const add = (spriteKey: string | undefined, team: 'player' | 'enemy') => {
    if (!spriteKey) return;
    const dedupeKey = `${spriteKey}:${team}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    specs.push({ spriteKey, team });
  };

  const deck =
    save.equippedDeck.length >= 4
      ? save.equippedDeck.filter((id) => Boolean(CARD_DEFS[id]))
      : [...STARTER_CARDS];
  for (const cid of deck) {
    const def = CARD_DEFS[cid];
    if (!def || def.kind !== 'unit') continue;
    add(def.walkSpriteKey, 'player');
    add(def.attackSpriteKey, 'player');
    add(def.fallbackWalkKey, 'player');
    add(def.fallbackAttackKey, 'player');
    if (save.awakenedCards?.includes(cid) && def.ascended) {
      add(def.ascended.walkSpriteKey, 'player');
      add(def.ascended.attackSpriteKey, 'player');
    }
  }

  const profile = BIOME_ENEMY_PROFILES[expeditionId];
  if (profile) {
    for (const role of ['goblin', 'archer', 'sapper', 'orc', 'boss'] as EnemyType[]) {
      const slot = profile.units[role];
      if (!slot) continue;
      add(slot.walkSpriteKey, 'enemy');
      add(slot.attackSpriteKey, 'enemy');
    }
  }

  return specs;
}
