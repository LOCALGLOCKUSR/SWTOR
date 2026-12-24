import { FACTION_LABEL, ROLE_LABEL } from "./catalog";
import { assetUrl, disciplineIcon } from "./icons";
import { displayDiscipline, displayStyle } from "./labels";
import { fightSeconds, perSecond, type SessionState } from "./session";

export type DiscordActivity = {
  details: string;
  state: string;
  largeText: string;
  smallText: string;
  largeImage: string;
  smallImage: string;
  largeIcon: string;
  smallIcon: string;
  elapsedLabel: string;
};

function clip(value: string, max = 128): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function healthLabel(state: SessionState): string | null {
  if (state.health === null || state.maxHealth === null || state.maxHealth <= 0) return null;
  const pct = Math.round((state.health / state.maxHealth) * 100);
  return `${formatNumber(state.health)} / ${formatNumber(state.maxHealth)} HP · ${pct}%`;
}

export function buildActivity(state: SessionState, elapsedLabel: string): DiscordActivity {
  const identity = [state.characterName, displayStyle(state.style), displayDiscipline(state.discipline)].filter(Boolean).join(" · ");
  const place = [state.area, state.difficulty, state.server].filter(Boolean).join(" · ");
  const seconds = fightSeconds(state);
  const dps = perSecond(state.fight.damage, seconds);
  const hps = perSecond(state.fight.healing, seconds);

  let details = identity || "Waiting for a character";
  let status = place || "Unknown area";

  if (state.dead) {
    details = [state.characterName, "Defeated"].filter(Boolean).join(" · ");
    status = place || "Out of combat";
  } else if (state.inCombat) {
    if (state.role === "heal") {
      details = `${formatNumber(hps)} HPS · ${formatNumber(state.fight.healing)} healing`;
    } else {
      details = `${formatNumber(dps)} DPS · ${formatNumber(state.fight.damage)} damage`;
    }
    status = ["In combat", state.target, state.area].filter(Boolean).join(" · ");
  }

  const largeBits = [
    state.role ? ROLE_LABEL[state.role] : null,
    healthLabel(state),
    state.faction ? FACTION_LABEL[state.faction] : null,
  ].filter(Boolean);

  const smallBits = [
    state.companion ? `Companion · ${state.companion}` : null,
    state.origin,
    state.inCombat ? "Combat" : state.dead ? "Defeated" : "Out of combat",
  ].filter(Boolean);

  const smallIcon = state.dead ? "dead" : state.faction ?? (state.role ?? "idle");
  const largeIcon = disciplineIcon(state.discipline, state.style);

  return {
    details: clip(details),
    state: clip(status),
    largeText: clip(largeBits.join(" · ") || "Star Wars: The Old Republic"),
    smallText: clip(smallBits.join(" · ")),
    largeImage: assetUrl(largeIcon),
    smallImage: assetUrl(smallIcon),
    largeIcon,
    smallIcon,
    elapsedLabel,
  };
}
