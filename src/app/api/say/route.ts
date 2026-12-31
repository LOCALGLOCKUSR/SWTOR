import { connection } from "next/server";
import { bubbleDuration, parseSay, type Bubble } from "@/lib/say";

// The streamer's last reply, kept in memory and shown as a bubble by the OBS overlay.
let bubble: Bubble | null = null;

// Only this computer may write a bubble: the desktop app sends no Origin, and a web page
// cannot send JSON here without a CORS preflight, which is never granted.
function local(request: Request): boolean {
  const host = request.headers.get("host") ?? "";
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) return false;
  const origin = request.headers.get("origin");
  if (origin && origin !== `http://${host}`) return false;
  return (request.headers.get("content-type") ?? "").startsWith("application/json");
}

export async function GET() {
  await connection();
  const left = bubble ? bubble.expiresAt - Date.now() : 0;
  return Response.json(
    { bubble: bubble && left > 0 ? { id: bubble.id, to: bubble.to, text: bubble.text, ms: left } : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  await connection();
  if (!local(request)) return Response.json({ error: "Request refused." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const parsed = parseSay(body?.text);
  if (!parsed) return Response.json({ error: "Write a message first." }, { status: 400 });

  const now = Date.now();
  bubble = { id: now, ...parsed, expiresAt: now + bubbleDuration(parsed.text) };
  return Response.json({ sent: true });
}
