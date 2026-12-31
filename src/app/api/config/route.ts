import { connection } from "next/server";
import { discordClientId, readConfig, writeConfig } from "@/lib/config";
import { forgetDetectedPaths, isDirectory, resolveGamePath } from "@/lib/detect";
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
    return Response.json({ error: "Local settings are unavailable in the demo." }, { status: 403 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Request refused." }, { status: 403 });
  }

  const body = (await request.json()) as { discordClientId?: string; gamePath?: string; logDir?: string };
  const current = await readConfig();
  const next = { ...current };

  if (body.discordClientId !== undefined) {
    const clientId = body.discordClientId.trim();
    if (!/^\d{17,20}$/.test(clientId)) {
      return Response.json({ error: "The Discord application ID must be 17 to 20 digits." }, { status: 400 });
    }
    next.discordClientId = clientId;
  }
  if (body.gamePath !== undefined) {
    const gamePath = body.gamePath.trim();
    if (!gamePath) {
      return Response.json({ error: "Enter the path to swtor.exe." }, { status: 400 });
    }
    const resolved = await resolveGamePath(gamePath);
    if (!resolved) {
      return Response.json({ error: "SWTOR was not found there. Choose the game folder or swtor.exe." }, { status: 400 });
    }
    next.gamePath = resolved;
  }
  if (body.logDir !== undefined) {
    const logDir = body.logDir.trim();
    if (logDir && !(await isDirectory(logDir))) {
      return Response.json({ error: "The combat log folder does not exist." }, { status: 400 });
    }
    next.logDir = logDir || undefined;
  }

  await writeConfig(next);
  forgetDetectedPaths();
  return Response.json({ ...next, configured: Boolean(next.discordClientId) });
}
