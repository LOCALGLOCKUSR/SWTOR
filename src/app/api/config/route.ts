import { connection } from "next/server";
import { discordClientId, readConfig, writeConfig } from "@/lib/config";
import { liveEnabled } from "@/lib/live";

function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function GET() {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ discordClientId: null, configured: false });
  }
  const clientId = await discordClientId();
  return Response.json({
    discordClientId: clientId,
    configured: Boolean(clientId),
  });
}

export async function POST(request: Request) {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ error: "La configuration locale est inactive en démonstration." }, { status: 403 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Requête refusée." }, { status: 403 });
  }

  const body = (await request.json()) as { discordClientId?: string };
  const clientId = body.discordClientId?.trim() ?? "";
  if (!/^\d{17,20}$/.test(clientId)) {
    return Response.json({ error: "L'identifiant Discord doit être un nombre de 17 à 20 chiffres." }, { status: 400 });
  }

  const current = await readConfig();
  await writeConfig({ ...current, discordClientId: clientId });
  return Response.json({ discordClientId: clientId, configured: true });
}
