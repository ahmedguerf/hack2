import { requireUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { recordEvents } from "@/lib/gamification";

/** Events only the browser can observe. Whitelisted and low-XP, so they can't be abused much. */
const CLIENT_EVENTS = new Set(["breathing_done", "outing_shared"]);

export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  const { event } = await body<{ event: string }>(req);
  if (!CLIENT_EVENTS.has(event)) throw new HttpError(400, "Unknown event");
  if (event === "outing_shared" && me.level < 2) throw new HttpError(403, "Sharing with a match opens at Level 2");
  const p = await recordEvents(me.id, [event]);
  return json({ progress: { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges } });
});
