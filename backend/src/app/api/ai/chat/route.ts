import { requireUser } from "@/lib/auth";
import { body, json, route } from "@/lib/http";
import { sageReply } from "@/lib/ai/sage";
import { recordEvents } from "@/lib/gamification";

type Msg = { role: "user" | "assistant"; content: string; voice?: boolean };

/** Chat with Sage (RAG + memory + profile context). Body: { messages } -> { reply, sources, progress? } */
export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  const { messages = [] } = await body<{ messages: Msg[] }>(req);
  const history = messages.slice(-20).map((m) => ({ role: m.role === "user" ? "user" as const : "assistant" as const, content: String(m.content).slice(0, 2000) }));
  const { reply, sources } = await sageReply(me, history);

  // challenge events: exactly when the 3rd user message / 3rd voice message is sent
  const userMsgs = messages.filter((m) => m.role === "user");
  const events: string[] = [];
  if (userMsgs.length === 3) events.push("chat_session");
  if (userMsgs.filter((m) => m.voice).length === 3 && userMsgs[userMsgs.length - 1]?.voice) events.push("chat_voice");
  const progress = events.length ? await recordEvents(me.id, events) : null;

  return json({ reply, sources, progress: progress && { xpGained: progress.xpGained, completed: progress.completed, awaiting: progress.awaiting, newBadges: progress.newBadges } });
});
