import {
  disciplineById,
  factionFromArea,
  originFromCompanion,
  serverName,
  type Faction,
  type Role,
} from "./catalog";
import {
  isDamage,
  isDeath,
  isEnterCombat,
  isExitCombat,
  isHeal,
  isLocalPlayer,
  isRevived,
  isTargetCleared,
  isTargetSet,
  parseAmount,
  parseArea,
  parseDiscipline,
  parseEntity,
  splitRecord,
} from "./parser";

export type FightStats = {
  startedAt: string | null;
  damage: number;
  healing: number;
  taken: number;
  hits: number;
  crits: number;
  biggestHit: number;
};

export type SessionState = {
  characterName: string | null;
  characterId: string | null;
  serverCode: string | null;
  server: string | null;
  area: string | null;
  areaId: string | null;
  difficulty: string | null;
  style: string | null;
  styleId: string | null;
  discipline: string | null;
  disciplineId: string | null;
  role: Role | null;
  faction: Faction | null;
  factionSource: string | null;
  origin: string | null;
  companion: string | null;
  inCombat: boolean;
  dead: boolean;
  health: number | null;
  maxHealth: number | null;
  target: string | null;
  lastEventAt: string | null;
  fight: FightStats;
  sessionDamage: number;
  sessionHealing: number;
  deaths: number;
  linesRead: number;
  fightEndedAt: string | null;
};

export function emptySession(): SessionState {
  return {
    characterName: null,
    characterId: null,
    serverCode: null,
    server: null,
    area: null,
    areaId: null,
    difficulty: null,
    style: null,
    styleId: null,
    discipline: null,
    disciplineId: null,
    role: null,
    faction: null,
    factionSource: null,
    origin: null,
    companion: null,
    inCombat: false,
    dead: false,
    health: null,
    maxHealth: null,
    target: null,
    lastEventAt: null,
    fight: emptyFight(),
    sessionDamage: 0,
    sessionHealing: 0,
    deaths: 0,
    linesRead: 0,
    fightEndedAt: null,
  };
}

function emptyFight(): FightStats {
  return {
    startedAt: null,
    damage: 0,
    healing: 0,
    taken: 0,
    hits: 0,
    crits: 0,
    biggestHit: 0,
  };
}

function rememberIdentity(state: SessionState, name: string | null, id: string | null) {
  // Another character in the same log: nothing known about the previous one still applies.
  if (id && state.characterId && id !== state.characterId) {
    Object.assign(state, emptySession(), { linesRead: state.linesRead, lastEventAt: state.lastEventAt });
  }
  if (name) state.characterName = name;
  if (id) state.characterId = id;
}

function confirmFaction(state: SessionState, faction: Faction, source: string, origin?: string) {
  if (!state.faction) {
    state.faction = faction;
    state.factionSource = source;
  }
  if (origin && !state.origin) state.origin = origin;
}

function noteHealth(state: SessionState, health: number | null, maxHealth: number | null) {
  if (health === null || maxHealth === null) return;
  if (health === 1 && maxHealth > 1) return;
  state.health = health;
  state.maxHealth = maxHealth;
  if (health <= 0) state.dead = true;
  if (health > 0) state.dead = false;
}

export function applyLine(state: SessionState, line: string): SessionState {
  const record = splitRecord(line.trim());
  if (!record) return state;
  state.linesRead += 1;
  state.lastEventAt = record.time;

  const source = parseEntity(record.source);
  const target = parseEntity(record.target);

  const area = parseArea(record);
  if (area) {
    rememberIdentity(state, source.name, source.id);
    state.area = area.name || state.area;
    state.areaId = area.id;
    state.difficulty = area.difficulty;
    if (area.server) {
      state.serverCode = area.server;
      state.server = serverName(area.server);
    }
    noteHealth(state, source.health, source.maxHealth);
    const faction = factionFromArea(area.name);
    if (faction) confirmFaction(state, faction, area.name);
    state.inCombat = false;
    state.fight = emptyFight();
    state.fightEndedAt = null;
    state.target = null;
    return state;
  }

  const discipline = parseDiscipline(record);
  if (discipline) {
    // Group members change discipline in this log too. Only AreaEntered names the local player.
    if (state.characterId && source.id !== state.characterId) return state;
    rememberIdentity(state, source.name, source.id);
    state.styleId = discipline.styleId;
    state.disciplineId = discipline.disciplineId;
    const info = disciplineById(discipline.disciplineId);
    if (info) {
      state.style = info.style;
      state.discipline = info.name;
      state.role = info.role;
    } else if (discipline.styleName) {
      state.style = discipline.styleName;
    }
    noteHealth(state, source.health, source.maxHealth);
    return state;
  }

  const localSource = isLocalPlayer(source, state.characterId, state.characterName);
  const localTarget = isLocalPlayer(target, state.characterId, state.characterName);

  if (source.kind === "companion" && source.ownerId && source.ownerId === state.characterId && source.name) {
    state.companion = source.name;
    const origin = originFromCompanion(source.name);
    if (origin) confirmFaction(state, origin.faction, source.name, origin.origin);
  }

  if (localSource) noteHealth(state, source.health, source.maxHealth);
  if (localTarget) noteHealth(state, target.health, target.maxHealth);

  if (localSource && isEnterCombat(record)) {
    state.inCombat = true;
    state.fight = emptyFight();
    state.fight.startedAt = record.time;
    state.fightEndedAt = null;
  }
  if (localSource && isExitCombat(record)) {
    state.inCombat = false;
    state.fightEndedAt = record.time;
    state.target = null;
  }
  if (localTarget && isDeath(record)) {
    state.dead = true;
    state.deaths += 1;
    state.health = 0;
  }
  if (localTarget && isRevived(record)) {
    state.dead = false;
  }
  if (localSource && isTargetSet(record)) {
    state.target = target.name;
  }
  if (localSource && isTargetCleared(record)) {
    state.target = null;
  }

  const amount = parseAmount(record.suffix);
  if (amount && localSource && isDamage(record)) {
    state.fight.damage += amount.effective;
    state.sessionDamage += amount.effective;
    state.fight.hits += 1;
    if (amount.critical) state.fight.crits += 1;
    if (amount.effective > state.fight.biggestHit) state.fight.biggestHit = amount.effective;
  }
  if (amount && localSource && isHeal(record)) {
    state.fight.healing += amount.effective;
    state.sessionHealing += amount.effective;
  }
  if (amount && localTarget && isDamage(record)) {
    state.fight.taken += amount.effective;
  }

  return state;
}

export function applyLog(lines: string[], initial?: SessionState): SessionState {
  const state = initial ?? emptySession();
  for (const line of lines) applyLine(state, line);
  return state;
}

export function fightSeconds(state: SessionState, nowLabel?: string): number {
  if (!state.fight.startedAt) return 0;
  const end = state.fightEndedAt ?? nowLabel ?? state.lastEventAt ?? state.fight.startedAt;
  return Math.max(1, secondsBetween(state.fight.startedAt, end));
}

function secondsBetween(start: string, end: string): number {
  const seconds = toSeconds(end) - toSeconds(start);
  // Log times have no date, so a large step back means the fight crossed midnight.
  return Math.max(0, seconds < -43_200 ? seconds + 86_400 : seconds);
}

function toSeconds(label: string): number {
  const [h, m, rest] = label.split(":");
  const [s, ms] = (rest ?? "0").split(".");
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms ?? 0) / 1000;
}

export function perSecond(total: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.round(total / seconds);
}
