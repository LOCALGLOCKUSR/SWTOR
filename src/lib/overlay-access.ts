// OBS loads local browser sources from this origin. Only it may read Holocom cross-origin.
export const OBS_ORIGIN = "http://absolute";

export function overlayHeaders(origin: string | null): Record<string, string> {
  if (origin !== OBS_ORIGIN) return {};
  return {
    "Access-Control-Allow-Origin": OBS_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Private-Network": "true",
    Vary: "Origin",
  };
}
