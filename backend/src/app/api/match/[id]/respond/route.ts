import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { evaluateBadges, recordEvents } from "@/lib/gamification";
import { emitToUser } from "@/lib/realtime";

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { accept } = await body<{ accept: boolean }>(req);
  const m = await db.getMatch((await params).id);
  if (!m || m.user_b !== me.id) throw new HttpError(404, "Match request not found");
  if (m.status !== "pending") throw new HttpError(409, "Already answered");
  const updated = await db.updateMatch(m.id, { status: accept ? "accepted" : "declined" });
  if (accept) {
    emitToUser(m.user_a, "match:accepted", { matchId: m.id, by: me.display_name });
    const requester = await db.getUserById(m.user_a);
    if (requester) await evaluateBadges(requester);
    const p = await recordEvents(me.id, ["match_request"]);
    return json({ match: updated, progress: { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges } });
  }
  return json({ match: updated });
});
