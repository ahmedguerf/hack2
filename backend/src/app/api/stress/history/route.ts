import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";

export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const sessions = await db.listStressSessions(me.id);
  return json({ sessions: sessions.slice(0, 30).map(({ baseline: _b, ...s }) => s) });
});
