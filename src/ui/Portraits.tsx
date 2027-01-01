import React from 'react';
import { CARD_DEFS, COMMANDER_DEFS, FACTION_DEFS } from '../game/data';
import { CardId, CommanderId } from '../game/saveSchema';
import { spriteRegistry } from '../game/sprites';
import { GameIcon } from './GameIcon';

export const CommanderPortrait: React.FC<{ commanderId: CommanderId; size?: number }> = ({
  commanderId,
  size = 44,
}) => {
  const cmd = COMMANDER_DEFS[commanderId];
  const hasReal = Boolean(cmd.portraitSpriteKey && spriteRegistry.get(cmd.portraitSpriteKey));
  if (hasReal) {
    return (
      <img
        src={`./sprites/${cmd.portraitSpriteKey}.webp`}
        alt={cmd.name}
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          objectFit: 'cover',
          borderRadius: Math.max(8, Math.round(size * 0.2)),
          border: `1.5px solid ${cmd.accentColor}`,
          flexShrink: 0,
          display: 'block',
        }}
      />
    );
  }
  return (
    <div
      className="card-spell-portrait"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.56),
        borderColor: cmd.accentColor,
      }}
      aria-label={cmd.name}
    >
      <GameIcon id={cmd.icon} size={Math.round(size * 0.6)} />
    </div>
  );
};

export const CardPortrait: React.FC<{
  cardId: CardId;
  size?: number;
  fluid?: boolean;
  showFactionCrest?: boolean;
  showFactionFrame?: boolean;
  awakened?: boolean;
}> = ({
  cardId,
  size = 52,
  fluid = false,
  showFactionCrest = false,
  showFactionFrame = false,
  awakened = false,
}) => {
  const def = CARD_DEFS[cardId];
  const factionDef = FACTION_DEFS[def.faction];
  const isAwakened = Boolean(awakened && def.ascended);
  const displayName = isAwakened && def.ascended ? def.ascended.name : def.name;
  const frameClass = showFactionFrame ? `faction-frame-${def.faction}` : '';
  const crestEl = showFactionCrest ? (
    <span
      className={`faction-crest-micro faction-${def.faction}`}
      aria-hidden="true"
    >
      <GameIcon id={factionDef.icon} size={Math.max(10, Math.round(size * 0.22))} />
    </span>
  ) : null;

  if (def.kind === 'building') {
    const key =
      (def.buildingSpriteKey && spriteRegistry.get(def.buildingSpriteKey)
        ? def.buildingSpriteKey
        : def.buildingFallbackSpriteKey) ?? 'tower_archer_lv3';
    return (
      <div
        className={frameClass}
        style={{
          position: 'relative',
          width: fluid ? '100%' : size,
          height: fluid ? '100%' : size,
          aspectRatio: '1 / 1',
          borderRadius: 10,
          border: showFactionFrame ? undefined : `1.5px solid ${factionDef.accentColor}`,
          background: 'radial-gradient(circle, rgba(255,255,255,0.14), rgba(0,0,0,0.4))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
        }}
      >
        <img
          src={`./sprites/${key}.webp`}
          alt={def.name}
          width={size - 4}
          height={size - 4}
          style={{
            width: fluid ? '92%' : size - 4,
            height: fluid ? '92%' : size - 4,
            aspectRatio: '1 / 1',
            objectFit: 'contain',
            display: 'block',
          }}
        />
        {crestEl}
      </div>
    );
  }
  if (def.kind === 'spell' || (!def.walkSpriteKey && !def.fallbackWalkKey)) {
    const hasSpellArt = Boolean(def.spellSpriteKey && spriteRegistry.get(def.spellSpriteKey));
    if (hasSpellArt) {
      return (
        <div
          className={frameClass}
          style={{
            position: 'relative',
            width: fluid ? '100%' : size,
            height: fluid ? '100%' : size,
            aspectRatio: '1 / 1',
            borderRadius: 10,
            border: showFactionFrame ? undefined : `1.5px solid ${factionDef.accentColor}`,
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <img
            src={`./sprites/${def.spellSpriteKey}.webp`}
            alt={def.name}
            width={size}
            height={size}
            style={{
              width: '100%',
              height: '100%',
              aspectRatio: '1 / 1',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          {crestEl}
        </div>
      );
    }
    return (
      <div
        className={`card-spell-portrait ${frameClass}`}
        style={{
          position: 'relative',
          width: fluid ? '100%' : size,
          height: fluid ? '100%' : size,
          aspectRatio: '1 / 1',
          fontSize: Math.round(size * 0.56),
          borderColor: showFactionFrame ? undefined : factionDef.accentColor,
        }}
      >
        <GameIcon id={def.spellIcon ?? 'spark'} size={Math.round(size * 0.6)} />
        {crestEl}
      </div>
    );
  }
  const targetWalkKey = isAwakened && def.ascended ? def.ascended.walkSpriteKey : def.walkSpriteKey;
  const hasReal = Boolean(targetWalkKey && spriteRegistry.get(targetWalkKey));
  const fallbackKey = isAwakened ? def.walkSpriteKey ?? def.fallbackWalkKey : def.fallbackWalkKey;
  const resolvedKey = hasReal ? targetWalkKey! : fallbackKey ?? targetWalkKey!;
  return (
    <div
      className={`card-sprite-portrait ${frameClass}`}
      style={{
        position: 'relative',
        width: fluid ? '100%' : size,
        height: fluid ? '100%' : size,
        aspectRatio: '1 / 1',
        backgroundImage: `url(./sprites/${resolvedKey}.webp)`,
        filter: !hasReal && !isAwakened && def.placeholderTint ? def.placeholderTint : undefined,
      }}
      aria-label={displayName}
    >
      {crestEl}
    </div>
  );
};
