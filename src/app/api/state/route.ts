import { connection } from "next/server";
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
  return Response.json({
    mode: "live",
    state: snapshot.state,
    file: snapshot.file,
    error: snapshot.error,
    logDir: snapshot.logDir,
    discord: snapshot.discord,
  });
}
