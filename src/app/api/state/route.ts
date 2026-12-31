import { connection } from "next/server";
import { installedVersion } from "@/lib/update";
import { overlayHeaders } from "@/lib/overlay-access";
import { ensureLive, liveEnabled, liveSnapshot } from "@/lib/live";
import { SAMPLE_LINES } from "@/lib/sample-log";

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: overlayHeaders(request.headers.get("origin")) });
}

export async function GET(request: Request) {
  await connection();
  const headers = overlayHeaders(request.headers.get("origin"));
  if (!liveEnabled()) {
    return Response.json({
      mode: "demo",
      lines: SAMPLE_LINES,
      discord: { connected: false, detail: "Demo preview" },
    }, { headers });
  }

  ensureLive();
  const snapshot = liveSnapshot();
  // The overlay only needs the game state: keep local paths out of its response.
  if (headers["Access-Control-Allow-Origin"]) {
    return Response.json(
      { mode: "live", state: snapshot.state, gameRunning: snapshot.gameRunning },
      { headers },
    );
  }
  return Response.json({
    mode: "live",
    state: snapshot.state,
    file: snapshot.file,
    error: snapshot.error,
    logDir: snapshot.logDir,
    gamePath: snapshot.gamePath,
    gameRunning: snapshot.gameRunning,
    discordRunning: snapshot.discordRunning,
    version: await installedVersion(),
    discord: snapshot.discord,
  });
}
