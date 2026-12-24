import { spawn } from "node:child_process";
import { connection } from "next/server";
import { findGamePath } from "@/lib/detect";
import { liveEnabled } from "@/lib/live";

function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function POST(request: Request) {
  await connection();
  if (!liveEnabled()) {
    return Response.json({ error: "Le lancement du jeu est disponible dans l'application installée." }, { status: 403 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Requête refusée." }, { status: 403 });
  }

  const gamePath = await findGamePath();
  if (!gamePath) {
    return Response.json({ error: "SWTOR est introuvable. Indique le chemin de swtor.exe." }, { status: 404 });
  }

  spawn(gamePath, [], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  return Response.json({ launched: true, gamePath });
}
