import { connection } from "next/server";
import { discordAppIsShared, discordClientId } from "@/lib/config";
import { installedVersion } from "@/lib/update";
import { discordAssetStatus } from "@/lib/discord-assets";
import { ensureLive, liveEnabled, liveSnapshot } from "@/lib/live";
import { SAMPLE_LINES } from "@/lib/sample-log";

export async function GET() {
  await connection();
  if (!liveEnabled()) {
    return Response.json({
      mode: "demo",
      lines: SAMPLE_LINES,
      discord: { connected: false, detail: "Aperçu de démonstration" },
    });
  }

  ensureLive();
  const snapshot = liveSnapshot();
  const clientId = await discordClientId();
  return Response.json({
    mode: "live",
    state: snapshot.state,
    file: snapshot.file,
    error: snapshot.error,
    logDir: snapshot.logDir,
    gamePath: snapshot.gamePath,
    gameRunning: snapshot.gameRunning,
    discordRunning: snapshot.discordRunning,
    discordConfigured: Boolean(clientId),
    discordShared: await discordAppIsShared(),
    discordClientId: clientId,
    version: await installedVersion(),
    discordAssets: await discordAssetStatus(),
    discord: snapshot.discord,
  });
}
