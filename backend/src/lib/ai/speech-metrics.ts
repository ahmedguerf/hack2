/**
 * Objective measures of what the patient said (no AI needed): words, speaking pace, filler words,
 * hedges, examples, questions asked back. Used to ground the simulation personas, the feedback and the
 * stress score in what actually happened instead of generic text.
 */
export interface AnswerTurn { content: string; durationMs?: number | null }

export interface AnswerMetrics {
  words: number; wpm: number | null; fillers: number; fillerWords: string[]; hedges: number;
  hasExample: boolean; asksQuestion: boolean; tooShort: boolean;
}

const FILLERS = /\b(um+|uh+|erm*|hmm+|you know|i mean|basically|actually|kind of|sort of|like,)/gi;
const HEDGES = /\b(maybe|i guess|i don'?t know|not sure|sorry|probably|i think maybe|just)\b/gi;
const EXAMPLE = /\b(for example|for instance|once|last (year|month|week|time)|when i|i remember|in my (job|class|team|school))\b/i;
const QUESTION = /\?|^(what|how|why|do you|did you|have you|are you|would you|could you|and you)\b/i;

export const countWords = (s: string) => (s.match(/[\p{L}\p{N}']+/gu) ?? []).length;

export function answerMetrics(t: AnswerTurn): AnswerMetrics {
  const words = countWords(t.content);
  const fillerWords = (t.content.match(FILLERS) ?? []).map((w) => w.toLowerCase().replace(/,$/, ""));
  const minutes = t.durationMs && t.durationMs > 1500 ? t.durationMs / 60000 : null;
  return {
    words,
    wpm: minutes ? Math.round(words / minutes) : null,
    fillers: fillerWords.length, fillerWords,
    hedges: (t.content.match(HEDGES) ?? []).length,
    hasExample: EXAMPLE.test(t.content),
    asksQuestion: QUESTION.test(t.content.trim()),
    tooShort: words < 8,
  };
}

export interface SessionMetrics {
  answers: number; totalWords: number; avgWords: number; avgWpm: number | null; maxWpm: number | null;
  fillers: number; fillerRate: number; topFillers: string[]; hedges: number; examples: number; questionsAsked: number; shortAnswers: number;
}

export function sessionMetrics(turns: AnswerTurn[]): SessionMetrics {
  const m = turns.map(answerMetrics);
  const totalWords = m.reduce((a, x) => a + x.words, 0);
  const paced = m.filter((x) => x.wpm !== null && x.words >= 5).map((x) => x.wpm!);
  const all = m.flatMap((x) => x.fillerWords);
  const freq = [...new Set(all)].sort((a, b) => all.filter((x) => x === b).length - all.filter((x) => x === a).length);
  return {
    answers: m.length, totalWords,
    avgWords: m.length ? Math.round(totalWords / m.length) : 0,
    avgWpm: paced.length ? Math.round(paced.reduce((a, x) => a + x, 0) / paced.length) : null,
    maxWpm: paced.length ? Math.max(...paced) : null,
    fillers: all.length, fillerRate: totalWords ? Math.round((all.length / totalWords) * 1000) / 1000 : 0, topFillers: freq.slice(0, 3),
    hedges: m.reduce((a, x) => a + x.hedges, 0),
    examples: m.filter((x) => x.hasExample).length,
    questionsAsked: m.filter((x) => x.asksQuestion).length,
    shortAnswers: m.filter((x) => x.tooShort).length,
  };
}

/** One-line, factual description of the last answer, for the AI persona to react to. */
export function describeAnswer(t: AnswerTurn): string {
  const m = answerMetrics(t);
  const notes = [`${m.words} words`];
  if (m.wpm) notes.push(`${m.wpm} words/min${m.wpm > 170 ? " (rushed)" : m.wpm < 90 ? " (slow, hesitant)" : ""}`);
  if (m.fillers) notes.push(`${m.fillers} filler word(s)`);
  if (m.tooShort) notes.push("very short, no detail");
  if (!m.tooShort && !m.hasExample) notes.push("no concrete example");
  if (m.hasExample) notes.push("gave an example");
  if (m.asksQuestion) notes.push("asked a question back");
  return notes.join(", ");
}
