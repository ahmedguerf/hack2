import type { ChatMessage } from "./llm";
import { retrieve, tokenize } from "./knowledge";
import { answerMetrics, describeAnswer, sessionMetrics, type SessionMetrics } from "./speech-metrics";
import type { Persona, Scenario } from "./scenarios";

/**
 * Meeting simulations. Each user turn carries what the browser measured: how long they spoke and the
 * posture and voice scores at that moment (0-100, higher = better). Personas get an objective note about the
 * last answer (length, pace, fillers, repetitions, example or not, posture/voice) so they react to it.
 */
export type SimTurn = { role: "user" | "assistant"; name?: string; content: string; durationMs?: number | null; posture?: number | null; voice?: number | null; repetitions?: number | null };

/** Knowledge notes relevant to a scenario (used by the feedback). */
const SCENARIO_NOTES: Record<string, string> = {
  job_interview: "job interview STAR example", presentation: "presentation structure", group_discussion: "group discussion speak up",
  debate: "disagree debate opinion", small_talk: "small talk open questions",
};

export function personaMessages(s: Scenario, persona: Persona, transcript: SimTurn[], topic?: string, threshold = 60): ChatMessage[] {
  const others = s.personas.filter((p) => p !== persona).map((p) => p.name).join(", ");
  const lastUser = [...transcript].reverse().find((t) => t.role === "user");
  const userTurns = transcript.filter((t) => t.role === "user").length;
  const system = `You are ${persona.name}, ${persona.role}, in a realistic spoken practice simulation on RECONNECT AI ("${s.title}").
${topic ? `Topic: "${topic}".\n` : ""}${others ? `Other AI participants: ${others}. The human participant is "You".\n` : ""}Your style: ${persona.style}.
The goal for the human: ${s.goal}

Rules:
- Speak naturally like in a real ${s.title.toLowerCase()}: 1-2 short sentences (under 30 words), no markdown, no stage directions, never mention being an AI.
- ALWAYS react to the human's last answer first: refer to a specific thing they said (their own words or idea).
- If their answer was very short or vague, ask a follow-up to get more detail instead of moving on. If it lacked an example where one is expected, ask for one.
- If the note says they seemed tense or rushed, slow down: reassure briefly ("take your time"), then ask a simpler question.
- Only move to a new question when the current one was answered. After about ${Math.max(6, userTurns + 1)} exchanges, wrap up politely.`;
  const msgs: ChatMessage[] = [{ role: "system", content: system }];
  for (const t of transcript.slice(-24)) {
    if (t.role === "user") msgs.push({ role: "user", content: t.content });
    else msgs.push(t.name === persona.name ? { role: "assistant", content: t.content } : { role: "user", content: `[${t.name}]: ${t.content}` });
  }
  if (lastUser) {
    const tense = (lastUser.posture != null && lastUser.posture < threshold) || (lastUser.voice != null && lastUser.voice < threshold);
    msgs.push({ role: "system", content: `Note about the human's last answer (do not read it out): ${describeAnswer(lastUser)}${tense ? `, seemed tense (posture ${lastUser.posture ?? "?"}/100, voice ${lastUser.voice ?? "?"}/100)` : ""}.` });
  }
  if (transcript.length === 0) msgs.push({ role: "user", content: "(The meeting starts. Open the conversation.)" });
  return msgs;
}

/* ---------------- local persona (no LLM key) ---------------- */

const PROBES: Record<string, string[]> = {
  job_interview: ["Could you give me a concrete example of that?", "What did you do exactly, and what was the result?", "Can you tell me a bit more about that?"],
  presentation: ["Could you develop that point a little?", "Why does that matter to you?", "Can you give us an example?"],
  group_discussion: ["Interesting, why do you think so?", "Can you say a bit more about that?", "Do you have an example?"],
  debate: ["What's your main argument for that?", "Do you have an example or evidence?", "Why do you think that's true?"],
  small_talk: ["Oh really? Tell me more!", "How did that happen?", "What do you like about it?"],
};

/** Short quote of the answer without filler words, e.g. "I'm a student". */
function quote(text: string): string | null {
  const q = text.replace(/\b(um+|uh+|erm*|hmm+|like,|you know,?)\s*/gi, "").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  if (!q) return null;
  const words = q.split(" ");
  return words.length <= 8 ? q : words.slice(0, 7).join(" ") + "…";
}

/** Next line without an LLM: acknowledge the answer, probe when it was thin, otherwise continue the script. */
export function localPersonaLine(s: Scenario, transcript: SimTurn[], threshold = 60): string {
  // how far the script went: an AI turn counts when it contains a scripted line (probes don't)
  const scripted = transcript.filter((t) => t.role === "assistant" && s.mockLines.some((l) => t.content.endsWith(l))).length;
  const next = s.mockLines[Math.min(scripted, s.mockLines.length - 1)];
  const last = transcript.at(-1);
  if (!last || last.role !== "user") return next;

  const m = answerMetrics(last);
  const prev = transcript.at(-2);
  const alreadyProbed = prev?.role === "assistant" && !s.mockLines.some((l) => prev.content.endsWith(l));
  const seed = transcript.length;
  const said = quote(last.content);
  const tense = (last.posture != null && last.posture < threshold) || (last.voice != null && last.voice < threshold);
  const calm = tense ? "Take your time, there's no rush. " : m.wpm && m.wpm > 170 ? "No hurry, we have time. " : "";

  if ((m.tooShort || (s.id === "job_interview" && !m.hasExample && m.words < 25)) && !alreadyProbed && scripted < s.mockLines.length - 1) {
    const probes = PROBES[s.id] ?? PROBES.small_talk;
    return `${calm}${said ? `You said "${said}". ` : ""}${probes[seed % probes.length]}`;
  }
  const acks = m.hasExample
    ? ["That's a clear example, thank you.", "Good, that example helps a lot.", "I like that you gave a concrete example."]
    : m.words > 40 ? ["Thanks, that was detailed.", "Okay, I follow you.", "That's a thoughtful answer."]
      : ["I see.", "Okay, thanks.", "Got it."];
  // don't stack two acknowledgements ("Thanks. That's interesting. ...")
  const nextHasAck = /^(that's|great|nice|interesting|good|thanks|i see|fair|well)/i.test(next);
  return `${calm}${nextHasAck ? "" : acks[seed % acks.length] + " "}${next}`.trim();
}

/* ---------------- feedback ---------------- */

export interface AnswerReview { question: string; answer: string; comment: string; words: number; wpm: number | null; posture: number | null; voice: number | null }

/** Pair each user answer with the AI line before it. */
function pairs(transcript: SimTurn[]) {
  const out: { q: string; a: SimTurn }[] = [];
  transcript.forEach((t, i) => {
    if (t.role !== "user") return;
    const q = [...transcript.slice(0, i)].reverse().find((x) => x.role === "assistant")?.content ?? "";
    out.push({ q, a: t });
  });
  return out;
}

/** Share of the question's keywords the answer picked up (rough relevance signal). */
function overlap(q: string, a: string) {
  const qt = new Set(tokenize(q)), at = new Set(tokenize(a));
  if (!qt.size) return 1;
  let n = 0; for (const t of qt) if (at.has(t)) n++;
  return n / qt.size;
}

function comment(q: string, a: SimTurn): string {
  const m = answerMetrics(a);
  if (m.tooShort) return `Very short (${m.words} words). Add one detail or example to give the other person something to react to.`;
  const bits: string[] = [];
  if (m.hasExample) bits.push("good concrete example");
  else bits.push("no concrete example yet: one would make it stronger");
  if (m.wpm && m.wpm > 170) bits.push(`fast pace (${m.wpm} words/min): pause between sentences`);
  if (m.repetitions >= 2) bits.push(`${m.repetitions} repeated words: breathe, then say the word once`);
  if (m.fillers >= 2) bits.push(`${m.fillers} filler words (${[...new Set(m.fillerWords)].join(", ")}): replace them with a short pause`);
  if ((a.posture != null && a.posture < 50) || (a.voice != null && a.voice < 50)) bits.push("you looked tense here, and you kept going: that's courage");
  return bits.join("; ").replace(/^./, (c) => c.toUpperCase()) + ".";
}

export function reviews(transcript: SimTurn[]): AnswerReview[] {
  return pairs(transcript).map(({ q, a }) => {
    const m = answerMetrics(a);
    return { question: q, answer: a.content.length > 220 ? a.content.slice(0, 220) + "…" : a.content, comment: comment(q, a), words: m.words, wpm: m.wpm, posture: a.posture ?? null, voice: a.voice ?? null };
  });
}

export function localFeedback(s: Scenario, transcript: SimTurn[]) {
  const answers = transcript.filter((t) => t.role === "user");
  const met = sessionMetrics(answers);
  const clamp = (n: number) => Math.max(1, Math.min(10, Math.round(n)));
  const connectors = (answers.map((a) => a.content).join(" ").match(/\b(because|first|then|finally|for example|so|however|also|that's why)\b/gi) ?? []).length;
  const rel = pairs(transcript).map(({ q, a }) => overlap(q, a.content));
  const relevance = rel.length ? rel.reduce((x, y) => x + y, 0) / rel.length : 0;

  const clarity = clamp(5 + Math.min(3, met.avgWords / 12) - met.fillerRate * 15 - (met.avgWpm && met.avgWpm > 170 ? 1.5 : 0) - met.shortAnswers * 0.7);
  const structure = clamp(3 + connectors * 0.8 + met.examples * 1.5);
  const relevanceScore = clamp(answers.length ? 4 + relevance * 10 + Math.min(2, answers.length / 3) : 2);

  const strengths: string[] = [];
  if (answers.length >= 3) strengths.push(`You kept the conversation going for ${answers.length} answers.`);
  if (met.examples) strengths.push(`You gave ${met.examples} concrete example${met.examples > 1 ? "s" : ""}.`);
  if (met.avgWpm && met.avgWpm <= 160) strengths.push(`Comfortable speaking pace (${met.avgWpm} words/min).`);
  if (met.questionsAsked) strengths.push("You asked questions back, which keeps a conversation two-way.");
  if (!strengths.length) strengths.push("You showed up and spoke: that's the hardest part.");

  const suggestions: string[] = [];
  if (met.shortAnswers) suggestions.push(`${met.shortAnswers} answer${met.shortAnswers > 1 ? "s were" : " was"} under 8 words: add one detail each time.`);
  if (!met.examples && s.id !== "small_talk") suggestions.push(s.id === "job_interview" ? "Use STAR: situation, task, action, result." : "Support your points with one concrete example.");
  if (met.avgWpm && met.avgWpm > 170) suggestions.push(`You spoke fast (${met.avgWpm} words/min). Aim for 120-150: finish a sentence, breathe, continue.`);
  if (met.repetitions >= 2) suggestions.push(`You repeated words ${met.repetitions} times. A short breath before each sentence helps.`);
  if (met.fillers >= 3) suggestions.push(`${met.fillers} filler words (${met.topFillers.join(", ")}). Replace them with a silent pause.`);
  if (s.id === "small_talk" && !met.questionsAsked) suggestions.push("Ask a question back, like 'And you?', to share the conversation.");
  if (!suggestions.length) suggestions.push("Next time, try a harder scenario or a new topic.");

  return {
    clarity, structure, relevance: relevanceScore,
    summary: answers.length
      ? `You gave ${answers.length} answer${answers.length > 1 ? "s" : ""} (${met.totalWords} words, about ${met.avgWords} per answer${met.avgWpm ? `, ${met.avgWpm} words/min` : ""}). ${met.examples ? "Your examples made your answers concrete." : "Adding examples is your next step."}`
      : "You joined the session, which is a first step. Next time, try to answer at least two questions.",
    strengths: strengths.slice(0, 3), suggestions: suggestions.slice(0, 3),
  };
}

export function feedbackPrompt(s: Scenario, transcript: SimTurn[], metrics: SessionMetrics, topic?: string): ChatMessage[] {
  const lines = transcript.map((t) => t.role === "user"
    ? `User: ${t.content}\n   [measured: ${describeAnswer(t)}${t.posture != null ? `, posture ${t.posture}/100` : ""}${t.voice != null ? `, voice ${t.voice}/100` : ""}]`
    : `${t.name ?? "AI"}: ${t.content}`).join("\n");
  const notes = retrieve(SCENARIO_NOTES[s.id] ?? s.title, 2, 0.5).map((r) => `- ${r.doc.title}: ${r.doc.text}`).join("\n");
  return [
    { role: "system", content: `You evaluate communication practice on RECONNECT AI. Be specific, constructive and kind. Judge only the communication (clarity, structure, relevance), never personality, anxiety or health.
Quote or paraphrase the user's actual answers. Use the measured data (words, pace, fillers, repetitions, posture and voice scores where 100 = composed); do not invent numbers.
Useful techniques:\n${notes}
Return ONLY JSON: {"clarity":0-10,"structure":0-10,"relevance":0-10,"summary":"2 sentences","strengths":["..",".."],"suggestions":["..",".."],"answers":[{"comment":"one sentence about each user answer, in order"}]}` },
    { role: "user", content: `Simulation: ${s.title}${topic ? ` (topic "${topic}")` : ""}. Goal: ${s.goal}\nSession metrics: ${JSON.stringify(metrics)}\n\nTranscript:\n${lines}` },
  ];
}
