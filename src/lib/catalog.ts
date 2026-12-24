export type Role = "tank" | "heal" | "dps";
export type Faction = "empire" | "republic";

export type DisciplineInfo = {
  id: string;
  name: string;
  style: string;
  role: Role;
};

export const DISCIPLINES: DisciplineInfo[] = [
  { id: "2031339142381586", name: "Éclairs", style: "Sorcier", role: "dps" },
  { id: "2031339142381584", name: "Folie", style: "Sorcier", role: "dps" },
  { id: "2031339142381587", name: "Corruption", style: "Sorcier", role: "heal" },
  { id: "2031339142381580", name: "Haine", style: "Assassin", role: "dps" },
  { id: "2031339142381582", name: "Obscurité", style: "Assassin", role: "tank" },
  { id: "2031339142381583", name: "Tromperie", style: "Assassin", role: "dps" },
  { id: "2031339142381576", name: "Vengeance", style: "Ravageur", role: "dps" },
  { id: "2031339142381577", name: "Immortalité", style: "Ravageur", role: "tank" },
  { id: "2031339142381578", name: "Rage", style: "Ravageur", role: "dps" },
  { id: "2031339142381572", name: "Annihilation", style: "Maraudeur", role: "dps" },
  { id: "2031339142381573", name: "Carnage", style: "Maraudeur", role: "dps" },
  { id: "2031339142381574", name: "Fureur", style: "Maraudeur", role: "dps" },
  { id: "2031339142381601", name: "Arsenal", style: "Mercenaire", role: "dps" },
  { id: "2031339142381598", name: "Artillerie novatrice", style: "Mercenaire", role: "dps" },
  { id: "2031339142381600", name: "Garde du corps", style: "Mercenaire", role: "heal" },
  { id: "2031339142381604", name: "Technicien du bouclier", style: "Spécialiste", role: "tank" },
  { id: "2031339142381602", name: "Pyrotechnie", style: "Spécialiste", role: "dps" },
  { id: "2031339142381605", name: "Prototype avancé", style: "Spécialiste", role: "dps" },
  { id: "2031339142381595", name: "Dissimulation", style: "Agent secret", role: "dps" },
  { id: "2031339142381593", name: "Létalité", style: "Agent secret", role: "dps" },
  { id: "2031339142381596", name: "Médecine", style: "Agent secret", role: "heal" },
  { id: "2031339142381591", name: "Tir à distance", style: "Tireur d'élite", role: "dps" },
  { id: "2031339142381592", name: "Ingénierie", style: "Tireur d'élite", role: "dps" },
  { id: "2031339142381589", name: "Virulence", style: "Tireur d'élite", role: "dps" },
  { id: "2031339142381618", name: "Télékinésie", style: "Érudit", role: "dps" },
  { id: "2031339142381616", name: "Équilibre", style: "Érudit", role: "dps" },
  { id: "2031339142381619", name: "Protection", style: "Érudit", role: "heal" },
  { id: "2031339142381620", name: "Infiltration", style: "Ombre", role: "dps" },
  { id: "2031339142381622", name: "Combat cinétique", style: "Ombre", role: "tank" },
  { id: "2031339142381623", name: "Sérénité", style: "Ombre", role: "heal" },
  { id: "2031339142381607", name: "Focus", style: "Gardien", role: "dps" },
  { id: "2031339142381610", name: "Vigilance", style: "Gardien", role: "dps" },
  { id: "2031339142381609", name: "Défense", style: "Gardien", role: "tank" },
  { id: "2031339142381613", name: "Combat", style: "Sentinelle", role: "dps" },
  { id: "2031339142381614", name: "Surveillance", style: "Sentinelle", role: "dps" },
  { id: "2031339142381611", name: "Concentration", style: "Sentinelle", role: "dps" },
  { id: "2031339142381636", name: "Artillerie", style: "Commando", role: "dps" },
  { id: "2031339142381634", name: "Assaut", style: "Commando", role: "dps" },
  { id: "2031339142381637", name: "Médecine de guerre", style: "Commando", role: "heal" },
  { id: "2031339142381638", name: "Plasmatechnie", style: "Avant-garde", role: "dps" },
  { id: "2031339142381641", name: "Maîtrise du bouclier", style: "Avant-garde", role: "tank" },
  { id: "2031339142381640", name: "Tactique", style: "Avant-garde", role: "dps" },
  { id: "2031339142381632", name: "Bagarre", style: "Malfrat", role: "dps" },
  { id: "2031339142381629", name: "Crapule", style: "Malfrat", role: "dps" },
  { id: "2031339142381631", name: "Chirurgie", style: "Malfrat", role: "heal" },
  { id: "2031339142381627", name: "Tir de précision", style: "Franc-tireur", role: "dps" },
  { id: "2031339142381628", name: "Sabotage", style: "Franc-tireur", role: "dps" },
  { id: "2031339142381625", name: "Combat déloyal", style: "Franc-tireur", role: "dps" },
];

const DISCIPLINE_BY_ID = new Map(DISCIPLINES.map((item) => [item.id, item]));

export function disciplineById(id: string | null): DisciplineInfo | null {
  if (!id) return null;
  return DISCIPLINE_BY_ID.get(id) ?? null;
}

export const ROLE_LABEL: Record<Role, string> = {
  tank: "Tank",
  heal: "Soigneur",
  dps: "DPS",
};

export const SERVERS: Record<string, string> = {
  he3000: "Star Forge",
  he3001: "Satele Shan",
  he4000: "Darth Malgus",
  he4001: "Tulak Hord",
  he4002: "The Leviathan",
};

export function serverName(code: string | null): string | null {
  if (!code) return null;
  return SERVERS[code] ?? code;
}

type AreaSignal = {
  names: string[];
  faction: Faction;
  origin?: string;
};

const AREA_SIGNALS: AreaSignal[] = [
  { names: ["korriban"], faction: "empire" },
  { names: ["hutta"], faction: "empire" },
  { names: ["vaiken spacedock", "spatiodock vaiken", "vaiken-raumdock", "imperial fleet", "flotte impériale", "flotte imperiale"], faction: "empire" },
  { names: ["tython"], faction: "republic" },
  { names: ["ord mantell"], faction: "republic" },
  { names: ["carrick station", "station carrick", "republic fleet", "flotte de la république", "flotte de la republique"], faction: "republic" },
];

const COMPANION_ORIGINS: Record<string, { origin: string; faction: Faction }> = {
  "t7-o1": { origin: "Chevalier Jedi", faction: "republic" },
  "kira carsen": { origin: "Chevalier Jedi", faction: "republic" },
  doc: { origin: "Chevalier Jedi", faction: "republic" },
  "sergeant rusk": { origin: "Chevalier Jedi", faction: "republic" },
  "lord scourge": { origin: "Chevalier Jedi", faction: "republic" },
  "qyzen fess": { origin: "Érudit Jedi", faction: "republic" },
  "tharan cedrax": { origin: "Érudit Jedi", faction: "republic" },
  zenith: { origin: "Érudit Jedi", faction: "republic" },
  "nadia grell": { origin: "Érudit Jedi", faction: "republic" },
  "felix iresso": { origin: "Érudit Jedi", faction: "republic" },
  holiday: { origin: "Érudit Jedi", faction: "republic" },
  "aric jorgan": { origin: "Soldat", faction: "republic" },
  "elara dorne": { origin: "Soldat", faction: "republic" },
  "m1-4x": { origin: "Soldat", faction: "republic" },
  "tanno vik": { origin: "Soldat", faction: "republic" },
  yuun: { origin: "Soldat", faction: "republic" },
  "corso riggs": { origin: "Contrebandier", faction: "republic" },
  bowdaar: { origin: "Contrebandier", faction: "republic" },
  risha: { origin: "Contrebandier", faction: "republic" },
  "akaavi spar": { origin: "Contrebandier", faction: "republic" },
  "guss tuno": { origin: "Contrebandier", faction: "republic" },
  vette: { origin: "Guerrier Sith", faction: "empire" },
  "malavai quinn": { origin: "Guerrier Sith", faction: "empire" },
  "jaesa willsaam": { origin: "Guerrier Sith", faction: "empire" },
  broonmark: { origin: "Guerrier Sith", faction: "empire" },
  pierce: { origin: "Guerrier Sith", faction: "empire" },
  "khem val": { origin: "Inquisiteur Sith", faction: "empire" },
  "andronikos revel": { origin: "Inquisiteur Sith", faction: "empire" },
  "ashara zavros": { origin: "Inquisiteur Sith", faction: "empire" },
  "talos drellik": { origin: "Inquisiteur Sith", faction: "empire" },
  xalek: { origin: "Inquisiteur Sith", faction: "empire" },
  mako: { origin: "Chasseur de primes", faction: "empire" },
  "gault rennow": { origin: "Chasseur de primes", faction: "empire" },
  "torian cadera": { origin: "Chasseur de primes", faction: "empire" },
  blizz: { origin: "Chasseur de primes", faction: "empire" },
  skadge: { origin: "Chasseur de primes", faction: "empire" },
  "kaliyo djannis": { origin: "Agent impérial", faction: "empire" },
  "vector hyllus": { origin: "Agent impérial", faction: "empire" },
  "doctor lokin": { origin: "Agent impérial", faction: "empire" },
  "raina temple": { origin: "Agent impérial", faction: "empire" },
  scorpio: { origin: "Agent impérial", faction: "empire" },
};

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function factionFromArea(areaName: string | null): Faction | null {
  if (!areaName) return null;
  const key = normalize(areaName);
  const match = AREA_SIGNALS.find((signal) => signal.names.some((name) => key === normalize(name)));
  return match?.faction ?? null;
}

export function originFromCompanion(companion: string | null): { origin: string; faction: Faction } | null {
  if (!companion) return null;
  return COMPANION_ORIGINS[normalize(companion)] ?? null;
}

export const FACTION_LABEL: Record<Faction, string> = {
  empire: "Empire",
  republic: "République",
};
