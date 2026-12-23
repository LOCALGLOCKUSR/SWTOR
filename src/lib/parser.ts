export type LogRecord = {
  time: string;
  source: string;
  target: string;
  ability: string;
  event: string;
  suffix: string;
};

export type Entity = {
  kind: "player" | "companion" | "npc" | "self" | "empty";
  name: string | null;
  id: string | null;
  ownerName: string | null;
  ownerId: string | null;
  health: number | null;
  maxHealth: number | null;
};

const EVENT = {
  area: "836045448953664",
  discipline: "836045448953665",
  enterCombat: "836045448945489",
  exitCombat: "836045448945490",
  death: "836045448945493",
  revived: "836045448945494",
  damage: "836045448945501",
  heal: "836045448945500",
  targetSet: "836045448953668",
  targetCleared: "836045448953669",
} as const;

export function splitRecord(line: string): LogRecord | null {
  const fields: string[] = [];
  let i = 0;
  while (fields.length < 5) {
    while (line[i] === " ") i += 1;
    if (line[i] !== "[") return null;
    const start = i + 1;
    let depth = 1;
    i += 1;
    while (i < line.length && depth > 0) {
      if (line[i] === "[") depth += 1;
      if (line[i] === "]") depth -= 1;
      i += 1;
    }
    if (depth !== 0) return null;
    fields.push(line.slice(start, i - 1));
  }
  return {
    time: fields[0],
    source: fields[1],
    target: fields[2],
    ability: fields[3],
    event: fields[4],
    suffix: line.slice(i).trim(),
  };
}

export function lastBracedId(value: string): string | null {
  const matches = [...value.matchAll(/\{(\d+)\}/g)];
  return matches.length ? matches[matches.length - 1][1] : null;
}

export function bracedIds(value: string): string[] {
  return [...value.matchAll(/\{(\d+)\}/g)].map((match) => match[1]);
}

export function parseEntity(field: string): Entity {
  if (!field) {
    return { kind: "empty", name: null, id: null, ownerName: null, ownerId: null, health: null, maxHealth: null };
  }
  if (field === "=") {
    return { kind: "self", name: null, id: null, ownerName: null, ownerId: null, health: null, maxHealth: null };
  }

  const healthMatch = field.match(/\((\d+)\/(\d+)\)\s*$/);
  const health = healthMatch ? Number(healthMatch[1]) : null;
  const maxHealth = healthMatch ? Number(healthMatch[2]) : null;
  const identity = field.split("|")[0] ?? field;

  if (identity.startsWith("@")) {
    const companionSplit = identity.split("/");
    const owner = companionSplit[0];
    const ownerMatch = owner.match(/^@(.+)#(\d+)$/);
    if (companionSplit.length > 1) {
      const companion = companionSplit.slice(1).join("/");
      const companionName = companion.replace(/\s*\{\d+\}:\d+\s*$/, "").trim();
      return {
        kind: "companion",
        name: companionName || null,
        id: lastBracedId(companion),
        ownerName: ownerMatch?.[1] ?? null,
        ownerId: ownerMatch?.[2] ?? null,
        health,
        maxHealth,
      };
    }
    return {
      kind: "player",
      name: ownerMatch?.[1] ?? identity.slice(1),
      id: ownerMatch?.[2] ?? null,
      ownerName: null,
      ownerId: null,
      health,
      maxHealth,
    };
  }

  const npcName = identity.replace(/\s*\{\d+\}:\d+\s*$/, "").trim();
  return {
    kind: "npc",
    name: npcName || null,
    id: lastBracedId(identity),
    ownerName: null,
    ownerId: null,
    health,
    maxHealth,
  };
}

export function eventIds(record: LogRecord): { action: string | null; detail: string | null } {
  const ids = bracedIds(record.event);
  return { action: ids[0] ?? null, detail: ids[1] ?? null };
}

export function parseAmount(suffix: string): { amount: number; effective: number; critical: boolean } | null {
  const match = suffix.match(/\((\d+)(\*)?(?:\s+~(\d+))?/);
  if (!match) return null;
  const amount = Number(match[1]);
  const effective = match[3] !== undefined ? Number(match[3]) : amount;
  return { amount, effective, critical: Boolean(match[2]) };
}

export function parseArea(record: LogRecord): { name: string; id: string | null; difficulty: string | null; server: string | null } | null {
  const ids = bracedIds(record.event);
  if (ids[0] !== EVENT.area) return null;
  const after = record.event.split(":").slice(1).join(":").trim();
  const name = after.replace(/\s*\{\d+\}.*$/, "").trim();
  const difficultyMatch = after.match(/\{\d+\}\s+(.+?)\s+\{\d+\}\s*$/);
  const serverMatch = record.suffix.match(/\((he\d+)\)/);
  return {
    name,
    id: ids[1] ?? null,
    difficulty: difficultyMatch?.[1]?.trim() ?? null,
    server: serverMatch?.[1] ?? null,
  };
}

export function parseDiscipline(record: LogRecord): { styleId: string | null; disciplineId: string | null; styleName: string | null } | null {
  const ids = bracedIds(record.event);
  if (ids[0] !== EVENT.discipline) return null;
  const after = record.event.split(":").slice(1).join(":").trim();
  const styleName = after.split("{")[0]?.trim() || null;
  return {
    styleId: ids[1] ?? null,
    disciplineId: ids[2] ?? null,
    styleName,
  };
}

export function isEnterCombat(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.enterCombat;
}

export function isExitCombat(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.exitCombat;
}

export function isDeath(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.death;
}

export function isRevived(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.revived;
}

export function isDamage(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.damage;
}

export function isHeal(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.heal;
}

export function isTargetSet(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.targetSet;
}

export function isTargetCleared(record: LogRecord): boolean {
  return eventIds(record).detail === EVENT.targetCleared;
}

export function isLocalPlayer(entity: Entity, characterId: string | null, characterName: string | null): boolean {
  if (entity.kind !== "player") return false;
  if (characterId && entity.id) return entity.id === characterId;
  if (characterName && entity.name) return entity.name === characterName;
  return false;
}
