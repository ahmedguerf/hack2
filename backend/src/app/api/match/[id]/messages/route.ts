import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { db } from "@/lib/db";
import { assertCanDm } from "@/lib/realtime";

export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { match, other } = await assertCanDm(me, (await params).id);
  return json({ match, other: { id: other.id, display_name: other.display_name, level: other.level }, messages: await db.listMessages(`dm:${match.id}`, 200) });
});
