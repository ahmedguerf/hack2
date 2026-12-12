import { assertFeature } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { roomsForLevel } from "@/lib/community";
import { onlineCount } from "@/lib/realtime";

export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  assertFeature(me, "community");
  return json({ level: me.level, rooms: roomsForLevel(me.level).map((r) => ({ ...r, online: onlineCount(`community:${r.id}`) })) });
});
