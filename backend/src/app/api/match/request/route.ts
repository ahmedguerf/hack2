import { assertFeature, canPeer } from "@/lib/access";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";
import { compatibility } from "@/lib/matching";
import { recordEvents } from "@/lib/gamification";
import { emitToUser } from "@/lib/realtime";

export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  const { userId } = await body<{ userId: string }>(req);
  const other = await db.getUserById(userId);
  if (!other || other.id === me.id) throw new HttpError(404, "User not found");
  assertFeature(me, "connect");
  if (!canPeer(me.level, other.level)) throw new HttpError(403, "You can only connect with people at Level 2 or 3");
  const existing = (await db.listMatches(me.id)).find((m) => (m.user_a === other.id || m.user_b === other.id) && m.status !== "declined");
  if (existing) throw new HttpError(409, "You already have a match with this person");

  const match = await db.createMatch({ id: uid(), user_a: me.id, user_b: other.id, status: "pending", score: compatibility(me, other).score, created_at: now() });
  emitToUser(other.id, "match:request", { matchId: match.id, from: me.display_name });
  const p = await recordEvents(me.id, ["match_request"]);
  return json({ match, progress: { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges } }, 201);
});
