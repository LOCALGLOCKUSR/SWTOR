import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { configDir } from "./config";
import { ddsToPng } from "./dds";
import { findGamePath } from "./detect";
import { swtorPathHash } from "./hashlittle";
import { readMypFile, readMypIndex, type MypEntry } from "./myp";
import { slugify } from "./icons";

const STYLE_FILES: Record<string, string> = {
  sorcier: "cc_ico_sorcerer",
  assassin: "cc_ico_assassin",
  ravageur: "cc_ico_juggernaut",
  maraudeur: "cc_ico_marauder",
  mercenaire: "cc_ico_mercenary",
  specialiste: "cc_ico_powertech",
  "agent-secret": "cc_ico_operative",
  "tireur-elite": "cc_ico_sniper",
  erudit: "cc_ico_sage",
  ombre: "cc_ico_shadow",
  gardien: "cc_ico_guardian",
  sentinelle: "cc_ico_sentinel",
  commando: "cc_ico_commando",
  "avant-garde": "cc_ico_vanguard",
  malfrat: "cc_ico_scoundrel",
  "franc-tireur": "cc_ico_gunslinger",
};

const DISCIPLINE_FILES: Record<string, string> = {
  eclairs: "fg_lightning",
  folie: "fg_madness",
  corruption: "fg_corruption",
  haine: "fg_hatred",
  obscurite: "fg_darkness",
  tromperie: "fg_deception",
  vengeance: "fg_vengeance",
  immortalite: "fg_immortal",
  rage: "fg_rage",
  annihilation: "fg_annihilation",
  carnage: "fg_carnage",
  fureur: "fg_fury",
  arsenal: "fg_arsenal",
  "artillerie-novatrice": "fg_innovative_ordnance",
  "garde-du-corps": "fg_bodyguard",
  "technicien-du-bouclier": "fg_shield_tech",
  pyrotechnie: "fg_pyrotech",
  "prototype-avance": "fg_advanced_prototype",
  dissimulation: "fg_concealment",
  letalite: "fg_lethality",
  medecine: "fg_medicine",
  "tir-a-distance": "fg_marksmanship",
  ingenierie: "fg_engineering",
  virulence: "fg_virulence",
  telekinesie: "fg_telekinetics",
  equilibre: "fg_balance",
  protection: "fg_seer",
  infiltration: "fg_infiltration",
  "combat-cinetique": "fg_kinetic_combat",
  serenite: "fg_serenity",
  focus: "fg_focus",
  vigilance: "fg_vigilance",
  defense: "fg_defense",
  combat: "fg_combat",
  surveillance: "fg_watchman",
  concentration: "fg_concentration",
  artillerie: "fg_gunnery",
  assaut: "fg_assault",
  "medecine-de-guerre": "fg_combat_medic",
  plasmatechnie: "fg_plasmatech",
  "maitrise-du-bouclier": "fg_shield_specialist",
  tactique: "fg_tactics",
  bagarre: "fg_scrapper",
  crapule: "fg_ruffian",
  chirurgie: "fg_sawbones",
  "tir-de-precision": "fg_sharpshooter",
  sabotage: "fg_sabotage",
  "combat-deloyal": "fg_dirty_fighting",
};

const FACTION_FILES: Record<string, string[]> = {
  empire: ["fg_emplogo", "icon_implogo_a"],
  republic: ["fg_replogo", "icon_replogo_a"],
};

function stemsFor(name: string): string[] {
  if (FACTION_FILES[name]) return FACTION_FILES[name];
  if (STYLE_FILES[name]) return [STYLE_FILES[name]];
  if (name.startsWith("discipline-")) {
    const stem = DISCIPLINE_FILES[name.slice("discipline-".length)];
    return stem ? [stem] : [];
  }
  return [];
}

function candidatePaths(stem: string): string[] {
  return [
    `/resources/gfx/icons/larger/${stem}.dds`,
    `/resources/gfx/icons/${stem}.dds`,
    `/resources/gfx/heraldry/icon/${stem}.dds`,
    `/resources/gfx/icons/heraldry/${stem}.dds`,
  ];
}

async function archiveCandidates(): Promise<string[]> {
  const game = await findGamePath();
  if (!game) return [];
  const retail = path.dirname(game);
  const root = path.dirname(path.dirname(retail));
  return [
    path.join(retail, "main_gfx_1.tor"),
    path.join(retail, "main_gfx_2.tor"),
    path.join(root, "Assets", "swtor_main_gfx_assets_1.tor"),
    path.join(root, "Assets", "swtor_main_gfx_assets_2.tor"),
  ];
}

type ArchiveIndex = { file: string; entries: Map<bigint, MypEntry> };
let archives: ArchiveIndex[] | null = null;

async function loadArchives(): Promise<ArchiveIndex[]> {
  if (archives) return archives;
  const loaded: ArchiveIndex[] = [];
  for (const file of await archiveCandidates()) {
    try {
      loaded.push({ file, entries: await readMypIndex(file) });
    } catch {
      // Missing archives are normal across install layouts.
    }
  }
  archives = loaded;
  return loaded;
}

export async function gameIconPng(name: string): Promise<Buffer | null> {
  const safe = slugify(name);
  if (!safe || safe !== name) return null;
  const cache = path.join(configDir(), "game-icons", `${safe}.png`);
  try {
    return await readFile(/* turbopackIgnore: true */ cache);
  } catch {
    // Cache miss.
  }

  const stems = stemsFor(safe);
  if (!stems.length) return null;
  const loaded = await loadArchives();
  for (const stem of stems) {
    for (const resource of candidatePaths(stem)) {
      const hash = swtorPathHash(resource);
      for (const archive of loaded) {
        const entry = archive.entries.get(hash);
        if (!entry) continue;
        try {
          const dds = await readMypFile(archive.file, entry);
          const png = ddsToPng(dds);
          await mkdir(/* turbopackIgnore: true */ path.dirname(cache), { recursive: true });
          await writeFile(/* turbopackIgnore: true */ cache, png);
          return png;
        } catch {
          // Try the next archive or path.
        }
      }
    }
  }
  return null;
}
