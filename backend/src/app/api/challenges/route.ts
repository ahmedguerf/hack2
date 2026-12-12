import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json, route, today } from "@/lib/http";
import { dailyChallenges } from "@/lib/gamification";

export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const date = today();
  const done = new Set((await db.listCompletions(me.id)).filter((c) => c.date === date).map((c) => c.challenge_id));
  return json({ date, challenges: dailyChallenges(me, date).map((c) => ({ ...c, manual: !c.event, completed: done.has(c.id) })) });
});
