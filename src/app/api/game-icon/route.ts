import { connection } from "next/server";
import { gameIconPng } from "@/lib/game-icons";

export async function GET(request: Request) {
  await connection();
  const name = new URL(request.url).searchParams.get("name") ?? "";
  const png = await gameIconPng(name);
  if (!png) return new Response("Icône du jeu introuvable", { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "no-store",
    },
  });
}
