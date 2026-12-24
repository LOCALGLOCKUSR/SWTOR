const STYLES: Record<string, string> = {
  Sorcier: "Sorcerer",
  Assassin: "Assassin",
  Ravageur: "Juggernaut",
  Maraudeur: "Marauder",
  Mercenaire: "Mercenary",
  Spécialiste: "Powertech",
  "Agent secret": "Operative",
  "Tireur d'élite": "Sniper",
  Érudit: "Sage",
  Ombre: "Shadow",
  Gardien: "Guardian",
  Sentinelle: "Sentinel",
  Commando: "Commando",
  "Avant-garde": "Vanguard",
  Malfrat: "Scoundrel",
  "Franc-tireur": "Gunslinger",
};

const DISCIPLINES: Record<string, string> = {
  Éclairs: "Lightning",
  Folie: "Madness",
  Corruption: "Corruption",
  Haine: "Hatred",
  Obscurité: "Darkness",
  Tromperie: "Deception",
  Vengeance: "Vengeance",
  Immortalité: "Immortal",
  Rage: "Rage",
  Annihilation: "Annihilation",
  Carnage: "Carnage",
  Fureur: "Fury",
  Arsenal: "Arsenal",
  "Artillerie novatrice": "Innovative Ordnance",
  "Garde du corps": "Bodyguard",
  "Technicien du bouclier": "Shield Tech",
  Pyrotechnie: "Pyrotech",
  "Prototype avancé": "Advanced Prototype",
  Dissimulation: "Concealment",
  Létalité: "Lethality",
  Médecine: "Medicine",
  "Tir à distance": "Marksmanship",
  Ingénierie: "Engineering",
  Virulence: "Virulence",
  Télékinésie: "Telekinetics",
  Équilibre: "Balance",
  Protection: "Seer",
  Infiltration: "Infiltration",
  "Combat cinétique": "Kinetic Combat",
  Sérénité: "Serenity",
  Focus: "Focus",
  Vigilance: "Vigilance",
  Défense: "Defense",
  Combat: "Combat",
  Surveillance: "Watchman",
  Concentration: "Concentration",
  Artillerie: "Gunnery",
  Assaut: "Assault Specialist",
  "Médecine de guerre": "Combat Medic",
  Plasmatechnie: "Plasmatech",
  "Maîtrise du bouclier": "Shield Specialist",
  Tactique: "Tactics",
  Bagarre: "Scrapper",
  Crapule: "Ruffian",
  Chirurgie: "Sawbones",
  "Tir de précision": "Sharpshooter",
  Sabotage: "Saboteur",
  "Combat déloyal": "Dirty Fighting",
};

export function displayStyle(style: string | null): string | null {
  if (!style) return null;
  return STYLES[style] ?? style;
}

export function displayDiscipline(discipline: string | null): string | null {
  if (!discipline) return null;
  return DISCIPLINES[discipline] ?? discipline;
}
