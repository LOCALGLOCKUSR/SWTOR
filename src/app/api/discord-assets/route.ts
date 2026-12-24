import { connection } from "next/server";
import { discordAssetStatus, openDiscordAssetDir, prepareDiscordAssets } from "@/lib/discord-assets";
import { liveEnabled } from "@/lib/live";

function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function GET() {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ error: "Les logos Discord se préparent dans l'application installée." }, { status: 403 });
  }
  prepareDiscordAssets();
  return Response.json(await discordAssetStatus());
}

export async function POST(request: Request) {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ error: "Les logos Discord se préparent dans l'application installée." }, { status: 403 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Requête refusée." }, { status: 403 });
  }
  prepareDiscordAssets();
  await openDiscordAssetDir();
  return Response.json(await discordAssetStatus());
}
