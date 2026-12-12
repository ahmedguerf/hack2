import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";
import { assertLevel3, eventWithPeople } from "@/lib/events";

type Ctx = { params: Promise<{ id: string }> };

/** Event detail; the group chat history is included for the host and participants. */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const me = await requireUser(req);
  assertLevel3(me);
  const e = await db.getEvent((await params).id);
  if (!e) throw new HttpError(404, "Event not found");
  const full = await eventWithPeople(e, me.id);
  return json({ event: full, messages: full.joined || full.isHost ? await db.listMessages(`event:${e.id}`, 200) : [] });
});

/** Cancel (host only). */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const me = await requireUser(req);
  assertLevel3(me);
  const e = await db.getEvent((await params).id);
  if (!e) throw new HttpError(404, "Event not found");
  if (e.host_id !== me.id) throw new HttpError(403, "Only the host can cancel the event");
  await db.deleteEvent(e.id);
  return json({ ok: true });
});
