import { readdir, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { configDir } from "./config";
import { blendRgba, ddsToRgba, encodePng } from "./dds";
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
  eclairs: "sorc_lightning",
  folie: "sorc_madness",
  corruption: "sorc_corruption",
  haine: "ass_hatred",
  obscurite: "ass_darkness",
  tromperie: "ass_deception",
  vengeance: "jugg_vengeance",
  immortalite: "jugg_immortal",
  rage: "jugg_rage",
  annihilation: "mar_annihilation",
  carnage: "mar_carnage",
  fureur: "mar_fury",
  arsenal: "merc_arsenal",
  "artillerie-novatrice": "merc_innovative_ordnance",
  "garde-du-corps": "merc_bodyguard",
  "technicien-du-bouclier": "power_shield_tech",
  pyrotechnie: "power_pyrotech",
  "prototype-avance": "power_advanced_prototype",
  dissimulation: "oper_concealment",
  letalite: "oper_lethality",
  medecine: "oper_medicine",
  "tir-a-distance": "snip_marksmanship",
  ingenierie: "snip_engineering",
  virulence: "snip_virulence",
  telekinesie: "sage_telekinetics",
  equilibre: "sage_balance",
  protection: "sage_seer",
  infiltration: "shad_infiltration",
  "combat-cinetique": "shad_kinetic_combat",
  serenite: "shad_serenity",
  focus: "guard_focus",
  vigilance: "guard_vigilance",
  defense: "guard_defense",
  combat: "sent_combat",
  surveillance: "sent_watchman",
  concentration: "sent_concentration",
  artillerie: "comm_gunnery",
  assaut: "comm_assault_specialist",
  "medecine-de-guerre": "comm_combat_medic",
  plasmatechnie: "van_plasmatech",
  "maitrise-du-bouclier": "van_shield_specialist",
  tactique: "van_tactics",
  bagarre: "scound_scrapper",
  crapule: "scound_ruffian",
  chirurgie: "scound_sawbones",
  "tir-de-precision": "gun_sharpshooter",
  sabotage: "gun_saboteur",
  "combat-deloyal": "gun_dirty_fighting",
};

const ROLE_FILES: Record<string, string> = {
  tank: "/resources/gfx/icons/character/role_tank.dds",
  heal: "/resources/gfx/icons/character/role_heal.dds",
  dps: "/resources/gfx/icons/character/role_dps.dds",
};

const FACTION_LAYERS: Record<string, { foreground: string; background: string; fallbacks: string[] }> = {
  empire: {
    foreground: "/resources/gfx/heraldry/icon/fg_emplogo.dds",
    background: "/resources/gfx/heraldry/icon/bg_emplogo.dds",
    fallbacks: [
      "/resources/gfx/heraldry/icon/icon_implogo_a.dds",
      "/resources/gfx/icons/smallbutton/ico_faction_emp.dds",
      "/resources/gfx/icons/smallbutton/ico_emp.dds",
    ],
  },
  republic: {
    foreground: "/resources/gfx/heraldry/icon/fg_replogo.dds",
    background: "/resources/gfx/heraldry/icon/bg_replogo.dds",
    fallbacks: [
      "/resources/gfx/heraldry/icon/icon_replogo_a.dds",
      "/resources/gfx/icons/smallbutton/ico_faction_rep.dds",
      "/resources/gfx/icons/smallbutton/ico_rep.dds",
    ],
  },
};

export function gameIconSources(name: string): string[] {
  if (FACTION_LAYERS[name]) {
    const faction = FACTION_LAYERS[name];
    return [faction.foreground, faction.background, ...faction.fallbacks];
  }
  if (STYLE_FILES[name]) return [`/resources/gfx/icons/larger/${STYLE_FILES[name]}.dds`];
  if (ROLE_FILES[name]) return [ROLE_FILES[name]];
  if (name.startsWith("discipline-")) {
    const stem = DISCIPLINE_FILES[name.slice("discipline-".length)];
    return stem ? [`/resources/gfx/icons/${stem}.dds`] : [];
  }
  return [];
}

async function listArchives(dir: string, pattern: RegExp): Promise<string[]> {
  try {
    const entries = await readdir(/* turbopackIgnore: true */ dir);
    return entries
      .filter((name) => pattern.test(name))
      .sort()
      .map((name) => path.join(dir, name));
  } catch {
    return [];
  }
}

async function archiveCandidates(): Promise<string[]> {
  const game = await findGamePath();
  if (!game) return [];
  const retail = path.dirname(game);
  const root = path.dirname(path.dirname(retail));
  const assets = path.join(root, "Assets");
  return [
    ...(await listArchives(assets, /^swtor_main_gfx_assets_\d+\.tor$/i)),
    ...(await listArchives(retail, /^main_gfx_\d+\.tor$/i)),
  ];
}

type ArchiveIndex = { file: string; entries: Map<bigint, MypEntry> };
let archives: ArchiveIndex[] | null = null;
let archiveKey = "";

async function loadArchives(): Promise<ArchiveIndex[]> {
  const files = await archiveCandidates();
  const key = files.join("|");
  if (archives && archiveKey === key) return archives;
  const loaded: ArchiveIndex[] = [];
  for (const file of files) {
    try {
      loaded.push({ file, entries: await readMypIndex(file) });
    } catch {
      // Missing archives are normal across install layouts.
    }
  }
  archives = loaded;
  archiveKey = key;
  return loaded;
}

async function readResource(resource: string): Promise<Buffer | null> {
  const hash = swtorPathHash(resource);
  for (const archive of await loadArchives()) {
    const entry = archive.entries.get(hash);
    if (!entry) continue;
    try {
      return await readMypFile(archive.file, entry);
    } catch {
      // Try the next archive.
    }
  }
  return null;
}

async function pngFor(name: string): Promise<Buffer | null> {
  const faction = FACTION_LAYERS[name];
  if (faction) {
    const [foreground, background] = await Promise.all([
      readResource(faction.foreground),
      readResource(faction.background),
    ]);
    if (foreground && background) {
      try {
        const blended = blendRgba(ddsToRgba(background), ddsToRgba(foreground));
        if (blended) return encodePng(blended.width, blended.height, blended.rgba);
      } catch {
        // Fall through to a single faction texture.
      }
    }
    for (const resource of [faction.foreground, ...faction.fallbacks]) {
      const dds = await readResource(resource);
      if (!dds) continue;
      try {
        const image = ddsToRgba(dds);
        return encodePng(image.width, image.height, image.rgba);
      } catch {
        // Try the next faction texture.
      }
    }
    return null;
  }

  for (const resource of gameIconSources(name)) {
    const dds = await readResource(resource);
    if (!dds) continue;
    try {
      const image = ddsToRgba(dds);
      return encodePng(image.width, image.height, image.rgba);
    } catch {
      // Try the next path.
    }
  }
  return null;
}

export async function gameIconPng(name: string): Promise<Buffer | null> {
  const safe = slugify(name);
  if (!safe || safe !== name) return null;
  const cache = path.join(configDir(), "game-icons-v2", `${safe}.png`);
  try {
    return await readFile(/* turbopackIgnore: true */ cache);
  } catch {
    // Cache miss.
  }

  if (!gameIconSources(safe).length) return null;
  const png = await pngFor(safe);
  if (!png) return null;
  await mkdir(/* turbopackIgnore: true */ path.dirname(cache), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ cache, png);
  return png;
}

export async function gameIconsReady(): Promise<boolean> {
  return (await gameIconPng("sorcier")) !== null;
}
