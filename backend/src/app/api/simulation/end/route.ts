import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { requireUser } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";
import { complete, parseJson } from "@/lib/ai/llm";
import { getScenario } from "@/lib/ai/scenarios";
import { feedbackPrompt, localFeedback, reviews, type SimTurn } from "@/lib/ai/simulation";
import { sessionMetrics } from "@/lib/ai/speech-metrics";
import { recordEvents } from "@/lib/gamification";

type Body = {
  scenario: string; topic?: string; transcript: SimTurn[];
  stress?: { baseline: Record<string, unknown>; timeline: { t: number; score: number }[]; alerts: number } | null;
};
type Feedback = ReturnType<typeof localFeedback> & { answers?: { comment?: string }[] };

/** End a simulation: measured speech metrics + AI feedback per answer, save practice + stress sessions, update challenges. */
export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  const b = await body<Body>(req);
  const s = getScenario(b.scenario);
  if (!s) throw new HttpError(404, "Unknown scenario");
  const transcript = (b.transcript ?? []).slice(-60);
  const userTurns = transcript.filter((t) => t.role === "user");

  const metrics = sessionMetrics(userTurns);
  const perAnswer = reviews(transcript);
  const fallback = localFeedback(s, transcript);
  const ai: Feedback = userTurns.length
    ? parseJson<Feedback>(await complete(feedbackPrompt(s, transcript, metrics, b.topic), { json: true, temperature: 0.3, maxTokens: 900, mock: () => JSON.stringify(fallback) }), fallback)
    : fallback;
  // the AI may rewrite the per-answer comments; the measured numbers always come from the metrics
  const answers = perAnswer.map((r, i) => ({ ...r, comment: ai.answers?.[i]?.comment || r.comment }));
  const { answers: _a, ...scores } = ai;
  const feedback = { ...fallback, ...scores, metrics, answers };

  const timeline = b.stress?.timeline ?? [];
  const avg = timeline.length ? timeline.reduce((a, x) => a + x.score, 0) / timeline.length : null;
  const sessionId = uid();
  await db.addPracticeSession({
    id: sessionId, user_id: me.id, kind: "meeting", scenario: s.id, transcript,
    feedback: { ...feedback, topic: b.topic ?? null, alerts: b.stress?.alerts ?? 0 }, avg_stress: avg === null ? null : Math.round(avg), created_at: now(),
  });
  if (b.stress && timeline.length) {
    await db.addStressSession({
      id: uid(), user_id: me.id, practice_session_id: sessionId, scenario: s.id, baseline: b.stress.baseline,
      timeline: timeline.slice(-600), avg_score: Math.round(avg!), peak_score: Math.max(...timeline.map((x) => x.score)),
      alerts: b.stress.alerts ?? 0, created_at: now(),
    });
  }

  const spoke = userTurns.length >= 2;
  const events = spoke ? ["meeting_session", `meeting_session:${s.id}`] : [];
  if (spoke && avg !== null && avg < env.stressThreshold) events.push("calm_session");
  if (spoke && metrics.avgWpm !== null && metrics.avgWpm >= 110 && metrics.avgWpm <= 160) events.push("calm_pace");
  if (metrics.examples > 0) events.push("example_given");
  const progress = await recordEvents(me.id, events);

  return json({
    sessionId, feedback, avgStress: avg === null ? null : Math.round(avg),
    peakStress: timeline.length ? Math.max(...timeline.map((x) => x.score)) : null, alerts: b.stress?.alerts ?? 0,
    progress: { xpGained: progress.xpGained, completed: progress.completed, newBadges: progress.newBadges },
    note: spoke ? null : "Answer at least twice to count the session for challenges.",
  });
});
