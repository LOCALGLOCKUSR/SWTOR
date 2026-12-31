export const SAY_MAX = 140;

export type Bubble = { id: number; to: string | null; text: string; expiresAt: number };

export function parseSay(input: unknown): { to: string | null; text: string } | null {
  if (typeof input !== "string") return null;
  let text = input.replace(/\s+/g, " ").trim();
  let to: string | null = null;
  const mention = /^@(\w{1,25})\s+(.+)$/.exec(text);
  if (mention) [, to, text] = mention;
  text = [...text].slice(0, SAY_MAX).join("");
  return text ? { to, text } : null;
}

/** Longer messages stay longer: 5 to 12 seconds. */
export function bubbleDuration(text: string): number {
  return Math.round(Math.min(12, Math.max(5, 4 + [...text].length / 16)) * 1000);
}
