import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { practicePlan } from "@/lib/ai/agents";

/** Practice coach agent: the recommended next exercise for the signed-in patient. */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const [sessions, stress] = await Promise.all([db.listPracticeSessions(me.id), db.listStressSessions(me.id)]);
  return json({ plan: await practicePlan(me, { sessions, stress }) });
});
