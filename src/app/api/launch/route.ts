import { connection } from "next/server";
import { findGamePath } from "@/lib/detect";
import { launchGame } from "@/lib/launch";
import { liveEnabled } from "@/lib/live";

function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function POST(request: Request) {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ error: "SWTOR can be launched from the installed app." }, { status: 403 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Request refused." }, { status: 403 });
  }

  const gamePath = await findGamePath();
  if (!gamePath) {
    return Response.json({ error: "SWTOR was not found. Set its folder in Holocom." }, { status: 404 });
  }

  try {
    const target = await launchGame(gamePath);
    return Response.json({ launched: true, gamePath, target });
  } catch {
    return Response.json({ error: "Windows could not start SWTOR." }, { status: 500 });
  }
}
