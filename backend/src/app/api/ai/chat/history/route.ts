import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { chatSummary } from "@/lib/ai/sage";

/** Saved Sage conversations (most recent first): summary, topics, goal, and the transcript. */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const chats = (await db.listPracticeSessions(me.id)).filter((s) => s.kind === "chat").slice(0, 30);
  return json({
    conversations: chats.map((s) => {
      const sum = chatSummary(s);
      return { id: s.id, created_at: s.created_at, summary: sum?.summary ?? null, topics: sum?.topics ?? [], next_goal: sum?.next_goal ?? null, transcript: s.transcript };
    }),
  });
});
