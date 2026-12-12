import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";
import { complete, parseJson } from "@/lib/ai/llm";
import { getScenario } from "@/lib/ai/scenarios";
import { feedbackPrompt, localFeedback, reviews, type SimTurn } from "@/lib/ai/simulation";
import { sessionMetrics } from "@/lib/ai/speech-metrics";
import { recordEvents } from "@/lib/gamification";
import { summarise } from "@/lib/stress";

type Body = {
  scenario: string; topic?: string; transcript: SimTurn[];
  stress?: { baseline: Record<string, unknown>; timeline: { t: number; posture: number | null; voice: number | null }[]; alerts: number } | null;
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

  // posture & voice timeline from the browser; answers also carry the scores measured while they were spoken
  const timeline = [
    ...(b.stress?.timeline ?? []),
    ...userTurns.filter((t) => t.voice != null || t.posture != null).map((t, i) => ({ t: -1 - i, posture: t.posture ?? null, voice: t.voice ?? null })),
  ];
  const comp = summarise(timeline);
  const composure = { posture: comp.avgPosture, voice: comp.avgVoice };
  const sessionId = uid();
  await db.addPracticeSession({
    id: sessionId, user_id: me.id, kind: "meeting", scenario: s.id, transcript,
    feedback: { ...feedback, topic: b.topic ?? null, alerts: b.stress?.alerts ?? 0, composure }, avg_stress: null, created_at: now(),
  });
  if (comp.avgOverall != null) {
    await db.addStressSession({
      id: uid(), user_id: me.id, practice_session_id: sessionId, scenario: s.id, baseline: b.stress?.baseline ?? {},
      timeline: timeline.slice(-600), avg_score: comp.avgOverall, peak_score: comp.lowest ?? comp.avgOverall,
      avg_posture: comp.avgPosture, avg_voice: comp.avgVoice,
      alerts: b.stress?.alerts ?? 0, created_at: now(),
    });
  }

  const spoke = userTurns.length >= 2;
  const events = spoke ? ["meeting_session", `meeting_session:${s.id}`] : [];
  if (spoke && comp.avgOverall !== null && comp.avgOverall >= 60) events.push("calm_session");
  if (spoke && metrics.avgWpm !== null && metrics.avgWpm >= 110 && metrics.avgWpm <= 160) events.push("calm_pace");
  // hard (Level 3) challenges
  if (spoke && comp.avgPosture != null && comp.avgVoice != null && comp.avgPosture >= 75 && comp.avgVoice >= 75) events.push("calm_session_strong");
  if (userTurns.length >= 5 && comp.avgOverall != null && (b.stress?.alerts ?? 0) === 0) events.push("steady_session");
  if (metrics.examples > 0) events.push("example_given");
  const progress = await recordEvents(me.id, events);

  return json({
    sessionId, feedback, composure, alerts: b.stress?.alerts ?? 0,
    progress: { xpGained: progress.xpGained, completed: progress.completed, awaiting: progress.awaiting, newBadges: progress.newBadges },
    note: spoke ? null : "Answer at least twice to count the session for challenges.",
  });
});
