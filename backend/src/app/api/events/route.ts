import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";
import { recordEvents } from "@/lib/gamification";
import { assertLevel3, eventWithPeople } from "@/lib/events";
import type { CommunityEvent } from "@/lib/types";

/** GET: upcoming community events (Level 3), the ones matching the patient's interests first. */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  assertLevel3(me);
  const since = new Date(Date.now() - 3 * 3600_000).toISOString(); // keep events that started less than 3 h ago
  const events = await Promise.all((await db.listEvents(since)).map((e) => eventWithPeople(e, me.id)));
  const fits = (e: CommunityEvent) => (e.interest && me.interests.includes(e.interest) ? 1 : 0);
  return json({ events: events.sort((a, b) => fits(b) - fits(a) || a.starts_at.localeCompare(b.starts_at)) });
});

/** POST: create an event (optionally from an outing suggestion). The host joins automatically. */
export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  assertLevel3(me);
  const b = await body<Partial<CommunityEvent>>(req);
  const title = String(b.title ?? "").trim().slice(0, 120);
  const starts = new Date(String(b.starts_at ?? ""));
  if (title.length < 3) throw new HttpError(400, "Give the event a title");
  if (isNaN(starts.getTime()) || starts.getTime() < Date.now() - 600_000) throw new HttpError(400, "Pick a date in the future");
  const mode = b.mode === "in_person" ? "in_person" : "online";
  const e: CommunityEvent = {
    id: uid(), host_id: me.id, host_name: me.display_name, title,
    description: String(b.description ?? "").trim().slice(0, 1000),
    interest: b.interest ? String(b.interest).slice(0, 40) : null,
    starts_at: starts.toISOString(), mode,
    location: b.location ? String(b.location).trim().slice(0, 300) : null,
    capacity: Math.max(2, Math.min(50, Number(b.capacity) || 8)),
    source: b.source && b.source.title ? { kind: b.source.kind ?? "idea", title: String(b.source.title).slice(0, 160), url: b.source.url ?? null } : null,
    created_at: now(),
  };
  await db.createEvent(e);
  await db.addParticipant({ event_id: e.id, user_id: me.id, display_name: me.display_name, created_at: now() });
  const p = await recordEvents(me.id, ["event_create"]);
  return json({ event: await eventWithPeople(e, me.id), progress: { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges } }, 201);
});
