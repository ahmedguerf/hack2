import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { body, json, now, route, uid } from "@/lib/http";
import { recordEvents } from "@/lib/gamification";
import { summarise } from "@/lib/ai/sage";

/** Save a Sage conversation with a summary; the summary becomes Sage's memory for the next conversations. */
export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  const { messages = [] } = await body<{ messages: { role: string; content: string }[] }>(req);
  const clean = messages.slice(-100).map((m) => ({ role: m.role === "user" ? "user" as const : "assistant" as const, content: String(m.content).slice(0, 2000) }));
  if (!clean.some((m) => m.role === "user")) return json({ saved: false, reason: "Say at least one thing to Sage before saving." });
  const summary = await summarise(me, clean);
  const session = { id: uid(), user_id: me.id, kind: "chat" as const, scenario: "sage", transcript: clean, feedback: { ...summary }, avg_stress: null, created_at: now() };
  await db.addPracticeSession(session);
  const p = await recordEvents(me.id, ["chat_saved"]);
  return json({ saved: true, session: { id: session.id, created_at: session.created_at, ...summary, messages: clean.length }, newBadges: p.newBadges, progress: { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges } });
});
