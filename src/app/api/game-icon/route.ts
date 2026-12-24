import { connection } from "next/server";
import { gameIconPng, gameIconsReady } from "@/lib/game-icons";

export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  if (params.get("ready") === "1") {
    return Response.json({ ready: await gameIconsReady() });
  }
  const name = params.get("name") ?? "";
  const png = await gameIconPng(name);
  if (!png) return new Response("Icône du jeu introuvable", { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "no-store",
    },
  });
}
