import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";
import { recordEvents } from "@/lib/gamification";
import type { Outing } from "@/lib/types";

/** GET: the patient's outing check-ins. POST: check in after an outing (how it went). */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  return json({ outings: await db.listOutings(me.id) });
});

export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  if (me.role === "doctor") throw new HttpError(403, "For patients");
  const b = await body<Partial<Outing>>(req);
  const title = String(b.title ?? "").trim().slice(0, 160);
  if (!title) throw new HttpError(400, "What did you go to?");
  const kind = (["movie", "event", "idea", "community_event"] as const).find((k) => k === b.kind) ?? "idea";
  const withWhom = (["alone", "match", "group"] as const).find((k) => k === b.with_whom) ?? "alone";
  const comfort = b.comfort ? Math.max(1, Math.min(5, Math.round(Number(b.comfort)))) : null;
  const outing: Outing = { id: uid(), user_id: me.id, kind, title, ref: b.ref ? String(b.ref).slice(0, 300) : null, with_whom: withWhom, comfort, note: b.note ? String(b.note).slice(0, 1000) : null, created_at: now() };
  await db.addOuting(outing);
  const events = ["outing_done"];
  if (withWhom === "match") events.push("outing_with_match");
  if (withWhom === "group") events.push("outing_group");
  const p = await recordEvents(me.id, events);
  return json({ outing, progress: { xpGained: p.xpGained, completed: p.completed, newBadges: p.newBadges } }, 201);
});
