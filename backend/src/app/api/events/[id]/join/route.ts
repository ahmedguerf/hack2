import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { HttpError, json, now, route } from "@/lib/http";
import { recordEvents } from "@/lib/gamification";
import { assertLevel3, eventWithPeople } from "@/lib/events";
import { emitToUser } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

/** Join an event (if there is room). */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const me = await requireUser(req);
  assertLevel3(me);
  const e = await db.getEvent((await params).id);
  if (!e) throw new HttpError(404, "Event not found");
  const people = await db.listParticipants(e.id);
  if (!people.some((p) => p.user_id === me.id)) {
    if (people.length >= e.capacity) throw new HttpError(409, "This event is full");
    await db.addParticipant({ event_id: e.id, user_id: me.id, display_name: me.display_name, created_at: now() });
    emitToUser(e.host_id, "event:joined", { eventId: e.id, title: e.title, name: me.display_name });
  }
  const p = await recordEvents(me.id, ["event_join"]);
  return json({ event: await eventWithPeople(e, me.id), progress: { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges } });
});

/** Leave an event (the host cancels instead). */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const me = await requireUser(req);
  assertLevel3(me);
  const e = await db.getEvent((await params).id);
  if (!e) throw new HttpError(404, "Event not found");
  if (e.host_id === me.id) throw new HttpError(400, "You're the host: cancel the event instead");
  await db.removeParticipant(e.id, me.id);
  return json({ event: await eventWithPeople(e, me.id) });
});
