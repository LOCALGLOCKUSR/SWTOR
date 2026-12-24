import { connection } from "next/server";
import { liveEnabled } from "@/lib/live";
import { installedVersion, isNewerVersion, latestPublishedVersion, startWindowsUpdate } from "@/lib/update";

function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function GET() {
  await connection();
  const current = await installedVersion();
  const latest = await latestPublishedVersion();
  return Response.json({
    current,
    latest,
    updateAvailable: Boolean(latest && isNewerVersion(latest, current)),
  });
}

export async function POST(request: Request) {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ error: "Updates install from the Windows app." }, { status: 403 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Request refused." }, { status: 403 });
  }
  try {
    await startWindowsUpdate();
    return Response.json({ started: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "The update could not be installed." },
      { status: 400 },
    );
  }
}
