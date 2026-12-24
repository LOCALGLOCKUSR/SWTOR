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
    return Response.json({ discordClientId: null, gamePath: null, logDir: null, configured: false });
  }
  const config = await readConfig();
  const clientId = await discordClientId();
  return Response.json({
    discordClientId: clientId,
    gamePath: config.gamePath ?? null,
    logDir: config.logDir ?? null,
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

  const body = (await request.json()) as { discordClientId?: string; gamePath?: string; logDir?: string };
  const current = await readConfig();
  const next = { ...current };

  if (body.discordClientId !== undefined) {
    const clientId = body.discordClientId.trim();
    if (!/^\d{17,20}$/.test(clientId)) {
      return Response.json({ error: "L'identifiant Discord doit être un nombre de 17 à 20 chiffres." }, { status: 400 });
    }
    next.discordClientId = clientId;
  }
  if (body.gamePath !== undefined) {
    const gamePath = body.gamePath.trim();
    if (!gamePath) {
      return Response.json({ error: "Indique le chemin de swtor.exe." }, { status: 400 });
    }
    if (!gamePath.toLowerCase().endsWith("swtor.exe")) {
      return Response.json({ error: "Le chemin doit pointer vers swtor.exe." }, { status: 400 });
    }
    next.gamePath = gamePath;
  }
  if (body.logDir !== undefined) next.logDir = body.logDir.trim();

  await writeConfig(next);
  return Response.json({ ...next, configured: Boolean(next.discordClientId) });
}
