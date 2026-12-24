import { connection } from "next/server";
import { installedVersion, isNewerVersion, latestPublishedVersion } from "@/lib/update";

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
