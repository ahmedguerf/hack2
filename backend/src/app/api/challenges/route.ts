import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json, route, today } from "@/lib/http";
import { dailyChallenges } from "@/lib/gamification";

/** Today's challenges: todo -> awaiting_proof (done, send a photo) -> completed (validated) | rejected (by the doctor). */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const date = today();
  const todays = (await db.listCompletions(me.id)).filter((c) => c.date === date);
  return json({
    date,
    challenges: dailyChallenges(me, date).map((c) => {
      const mine = todays.filter((x) => x.challenge_id === c.id);
      const cur = mine.find((x) => (x.status ?? "completed") === "completed") ?? mine.find((x) => x.status === "awaiting_proof") ?? mine.find((x) => x.status === "rejected");
      const status = cur ? (cur.status ?? "completed") : "todo";
      return { ...c, manual: !c.event, status, completed: status === "completed", proofId: cur?.proof_id ?? null };
    }),
  });
});
