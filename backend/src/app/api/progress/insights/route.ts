import { db } from "@/lib/db";
import { isValidated } from "@/lib/types";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { insights } from "@/lib/ai/agents";

/** Insights agent: a summary of the signed-in patient's journey, written for them. */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const [sessions, stress, completions] = await Promise.all([db.listPracticeSessions(me.id), db.listStressSessions(me.id), db.listCompletions(me.id).then((cs) => cs.filter(isValidated))]);
  return json({ insights: await insights(me, { sessions, stress, completions }, "patient") });
});
