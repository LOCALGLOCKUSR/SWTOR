const STYLE_SLUGS: Record<string, string> = {
  Sorcier: "sorcier",
  Assassin: "assassin",
  Ravageur: "ravageur",
  Maraudeur: "maraudeur",
  Mercenaire: "mercenaire",
  Spécialiste: "specialiste",
  "Agent secret": "agent-secret",
  "Tireur d'élite": "tireur-elite",
  Érudit: "erudit",
  Ombre: "ombre",
  Gardien: "gardien",
  Sentinelle: "sentinelle",
  Commando: "commando",
  "Avant-garde": "avant-garde",
  Malfrat: "malfrat",
  "Franc-tireur": "franc-tireur",
};

export const STYLE_LOGOS = Object.entries(STYLE_SLUGS).map(([name, slug]) => ({ name, slug }));

export const FACTION_LOGOS = [
  { name: "République", slug: "republic" },
  { name: "Empire", slug: "empire" },
] as const;

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function iconPath(name: string): string {
  return `/icons/${name}.png`;
}

export function styleIcon(style: string | null): string {
  if (!style) return "unknown";
  return STYLE_SLUGS[style] ?? "unknown";
}

export function disciplineIcon(discipline: string | null, style: string | null): string {
  if (discipline) return `discipline-${slugify(discipline)}`;
  return styleIcon(style);
}

export function assetBase(): string {
  return (
    process.env.HOLOCOM_ASSET_BASE?.replace(/\/$/, "") ||
    "https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/public/icons"
  );
}

export function assetUrl(name: string): string {
  return `${assetBase()}/${name}.png`;
}
