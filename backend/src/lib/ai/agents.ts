import { complete, parseJson, type ChatMessage } from "./llm";
import { composureSessions } from "../composure";
import { SCENARIOS } from "./scenarios";
import { today } from "../core";
import type { ChallengeCompletion, PracticeSession, StressSession, User } from "../types";

/**
 * The AI agents from the project brief (section 4) that are not conversations:
 *  - Practice coach   ("Personalized Practice"): picks the next exercise from preferences and past practice.
 *  - Insights agent   ("Progress Insights"): summarises the journey, for the patient or for their doctor.
 *  - Icebreaker agent ("Smart Matching"): conversation starters for two matched people.
 * Every agent has a rule-based fallback, used when no LLM key is configured or the call fails.
 * Results are cached in memory (per user, per day, per amount of activity) to stay within free-tier quotas.
 */

const RULES = `You work for RECONNECT AI, a platform helping people with social anxiety practise conversations and build real connections at their own pace.
Be warm, concrete and non-judgmental. Never diagnose, never comment on personality or clinical anxiety, focus on communication habits and progress. Reply with JSON only.`;

const cache = new Map<string, unknown>();
async function cached<T>(key: string, make: () => Promise<T>): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const v = await make();
  if (cache.size > 500) cache.clear();
  cache.set(key, v);
  return v;
}

type Activity = { sessions: PracticeSession[]; stress: StressSession[]; completions?: ChallengeCompletion[] };

/** Compact, transcript-free description of the user's activity for the prompts. */
function activitySummary(u: User, a: Activity) {
  return {
    level: u.level, xp: u.xp, streak: u.streak, interests: u.interests, comm_prefs: u.comm_prefs,
    sessions: a.sessions.slice(0, 10).map((s) => {
      const f = (s.feedback ?? {}) as Record<string, unknown>;
      return {
        kind: s.kind, scenario: s.scenario, date: s.created_at.slice(0, 10), composure: (s.feedback as { composure?: unknown } | null)?.composure,
        scores: s.kind === "meeting" ? { clarity: f.clarity, structure: f.structure, relevance: f.relevance } : undefined,
        suggestions: Array.isArray(f.suggestions) ? (f.suggestions as string[]).slice(0, 2) : undefined,
      };
    }),
    composure_0_100_higher_is_better: composureSessions(a.stress).slice(0, 10).map((s) => ({ scenario: s.scenario, posture: s.avg_posture, voice: s.avg_voice, calm_breaks: s.alerts })),
    challenges_completed: a.completions?.length,
  };
}

/* ------------------------------------------------------------------ */
/* Practice coach                                                      */
/* ------------------------------------------------------------------ */

export interface PracticePlan { scenario: string; topic: string | null; title: string; reason: string; tip: string }

function mockPlan(u: User, a: Activity): PracticePlan {
  const available = SCENARIOS.filter((s) => s.level <= u.level);
  const count = (id: string) => a.sessions.filter((s) => s.scenario === id).length;
  const chats = a.sessions.filter((s) => s.kind === "chat").length;
  if (!a.sessions.length || (chats === 0 && a.sessions.length < 2)) {
    return { scenario: "sage", topic: null, title: "Warm up with Sage", reason: "A short, private chat is the easiest way to start.", tip: "Say one sentence about your day. That's enough." };
  }
  const pick = [...available].sort((x, y) => count(x.id) - count(y.id))[0];
  const interest = u.interests[0];
  const topic = pick.topics?.find((t) => interest && t.toLowerCase().includes(interest.toLowerCase())) ?? pick.topics?.[0] ?? null;
  const recent = composureSessions(a.stress)[0];
  return {
    scenario: pick.id, topic, title: pick.title,
    reason: count(pick.id) === 0 ? "You haven't tried this one yet. New situations build confidence." : "This is the situation you've practised least.",
    tip: recent && ((recent.avg_posture ?? 100) < 50 || (recent.avg_voice ?? 100) < 50)
      ? (recent.avg_voice ?? 100) < (recent.avg_posture ?? 100)
        ? "Last time your voice was tense. Breathe out slowly and speak a little slower."
        : "Last time your posture was tense. Drop your shoulders and keep your hands open."
      : pick.goal,
  };
}

export async function practicePlan(u: User, a: Activity): Promise<PracticePlan> {
  return cached(`plan:${u.id}:${today()}:${a.sessions.length}:${u.level}`, async () => {
    const fallback = mockPlan(u, a);
    const options = [{ id: "sage", title: "Free conversation with Sage" }, ...SCENARIOS.filter((s) => s.level <= u.level).map((s) => ({ id: s.id, title: s.title, topics: s.topics }))];
    const messages: ChatMessage[] = [
      { role: "system", content: RULES },
      {
        role: "user", content:
          `Choose the single best next practice for this user.\nOptions: ${JSON.stringify(options)}\nUser activity: ${JSON.stringify(activitySummary(u, a))}\n` +
          `Prefer what they practised least or where feedback was weakest, ease off when stress was high, use their interests for the topic.\n` +
          `Return {"scenario": option id, "topic": one of that option's topics or a short topic linked to their interests or null, "title": short title, "reason": one sentence, "tip": one concrete sentence}`,
      },
    ];
    const plan = parseJson<PracticePlan>(await complete(messages, { json: true, temperature: 0.5, maxTokens: 250, mock: () => JSON.stringify(fallback) }), fallback);
    return options.some((o) => o.id === plan.scenario) && plan.reason ? plan : fallback;
  });
}

/* ------------------------------------------------------------------ */
/* Progress insights                                                   */
/* ------------------------------------------------------------------ */

export interface Insights { summary: string; highlights: string[]; next_step: string }

function mockInsights(u: User, a: Activity, audience: "patient" | "doctor"): Insights {
  const meetings = a.sessions.filter((s) => s.kind === "meeting");
  const who = audience === "patient" ? "You" : u.display_name.split(" ")[0];
  const has = audience === "patient" ? "have" : "has";
  const highlights: string[] = [];
  if (a.sessions.length) highlights.push(`${a.sessions.length} practice session${a.sessions.length > 1 ? "s" : ""} (${meetings.length} simulation${meetings.length === 1 ? "" : "s"}).`);
  if (u.streak > 1) highlights.push(`${u.streak}-day streak.`);
  const comp = composureSessions(a.stress);
  if (comp.length) {
    const last = comp[0];
    highlights.push(`Last simulation: posture ${last.avg_posture ?? "—"}/100, voice ${last.avg_voice ?? "—"}/100.`);
    if (comp.length >= 2 && comp[0].avg_score > comp[comp.length - 1].avg_score) highlights.push(`Composure improved from ${Math.round(comp[comp.length - 1].avg_score)} to ${Math.round(comp[0].avg_score)}.`);
  }
  if (a.completions?.length) highlights.push(`${a.completions.length} challenge${a.completions.length > 1 ? "s" : ""} completed.`);
  return {
    summary: a.sessions.length
      ? `${who} ${has} started practising regularly at Level ${u.level}, with ${u.xp} XP so far.`
      : `${who} ${has}n't practised yet. The first conversation is the hardest step.`,
    highlights: highlights.length ? highlights : ["No activity recorded yet."],
    next_step: a.sessions.length ? "Try a scenario that hasn't been practised yet, at a comfortable pace." : "Start with a short chat with Sage.",
  };
}

export async function insights(u: User, a: Activity, audience: "patient" | "doctor"): Promise<Insights> {
  return cached(`ins:${audience}:${u.id}:${today()}:${a.sessions.length}:${composureSessions(a.stress).length}:${a.completions?.length ?? 0}`, async () => {
    const fallback = mockInsights(u, a, audience);
    const voice = audience === "patient"
      ? "Write to the user directly (\"you\"), encouraging and specific."
      : `Write for the user's doctor, in the third person (the user's display name is ${u.display_name}), factual and concise, about practice activity only (no diagnosis).`;
    const messages: ChatMessage[] = [
      { role: "system", content: RULES },
      {
        role: "user", content:
          `Summarise this user's journey on the platform. ${voice}\nActivity: ${JSON.stringify(activitySummary(u, a))}\n` +
          `Return {"summary": 2 sentences, "highlights": 2-4 short factual bullet strings (trends in feedback scores and stress, consistency), "next_step": one concrete sentence}`,
      },
    ];
    const r = parseJson<Insights>(await complete(messages, { json: true, temperature: 0.4, maxTokens: 400, mock: () => JSON.stringify(fallback) }), fallback);
    return r.summary && Array.isArray(r.highlights) ? r : fallback;
  });
}

/* ------------------------------------------------------------------ */
/* Icebreakers                                                         */
/* ------------------------------------------------------------------ */

const OPENERS: Record<string, string> = {
  technology: "What's a piece of tech or an app you couldn't live without?",
  music: "What have you been listening to lately?",
  sports: "Do you play or follow any sport?",
  gaming: "What game are you playing these days?",
  books: "Read anything good recently?",
  movies: "Seen a film or series you'd recommend?",
  art: "Do you draw, paint or make anything yourself?",
  travel: "Where's a place you'd love to visit?",
  science: "Is there a science topic you could talk about for hours?",
  cooking: "What's your go-to dish when you cook?",
  languages: "Which language would you love to speak fluently?",
  nature: "Do you have a favourite place outdoors?",
  photography: "What do you like to take photos of?",
  fitness: "What's your favourite way to stay active?",
  anime: "Which anime would you recommend to a beginner?",
  volunteering: "Have you volunteered for something that meant a lot to you?",
};

export async function icebreakers(me: User, other: User): Promise<string[]> {
  const shared = me.interests.filter((i) => other.interests.includes(i));
  return cached(`ice:${[me.id, other.id].sort().join(":")}:${shared.join(",")}`, async () => {
    const fallback = [
      ...shared.map((i) => OPENERS[i.toLowerCase()]).filter(Boolean),
      "Hi! How's your day going so far?",
      "What do you like to do to relax?",
      "What made you pick your interests on your profile?",
    ].slice(0, 3);
    const messages: ChatMessage[] = [
      { role: "system", content: RULES },
      {
        role: "user", content:
          `Two people were matched on shared interests and want to start chatting. Shared interests: ${JSON.stringify(shared)}. Other interests of the person you write for: ${JSON.stringify(me.interests)}. Their match's interests: ${JSON.stringify(other.interests)}.\n` +
          `Write 3 short, friendly, low-pressure first messages they could send (one open question each, under 15 words, no names, no emojis).\nReturn {"openers": [3 strings]}`,
      },
    ];
    const r = parseJson<{ openers?: string[] }>(await complete(messages, { json: true, temperature: 0.8, maxTokens: 200, mock: () => JSON.stringify({ openers: fallback }) }), { openers: fallback });
    return Array.isArray(r.openers) && r.openers.length ? r.openers.slice(0, 3).map(String) : fallback;
  });
}
