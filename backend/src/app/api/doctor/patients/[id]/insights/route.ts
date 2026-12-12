import { db } from "@/lib/db";
import { isValidated } from "@/lib/types";
import { requireDoctor, requirePatientOf } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { insights } from "@/lib/ai/agents";

/** Insights agent: a summary of a patient's practice activity, written for their doctor. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const doctor = await requireDoctor(req);
  const p = await requirePatientOf(doctor, (await params).id);
  const [sessions, stress, completions] = await Promise.all([db.listPracticeSessions(p.id), db.listStressSessions(p.id), db.listCompletions(p.id).then((cs) => cs.filter(isValidated))]);
  return json({ insights: await insights(p, { sessions, stress, completions }, "doctor") });
});
