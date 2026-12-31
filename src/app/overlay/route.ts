import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

// Serves the streamer's own overlay.html from the install folder (updates keep it), so an
// OBS browser source shares Holocom's origin and can read /api/state.
export async function GET() {
  await connection();
  try {
    const html = await readFile(
      path.join(/* turbopackIgnore: true */ process.cwd(), "..", "overlay.html"),
      "utf8",
    );
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response("Put your overlay.html in the Holocom install folder.", { status: 404 });
  }
}
