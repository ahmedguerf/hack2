import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";
import { completeManual } from "@/lib/gamification";

/** Complete a manual challenge (e.g. a reflection). Automatic ones complete themselves from app events. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const res = await completeManual(me, (await params).id);
  if (!res) throw new HttpError(400, "This challenge isn't available, is already done, or completes automatically.");
  return json({ xpGained: res.xpGained, completed: res.completed, newBadges: res.newBadges });
});
