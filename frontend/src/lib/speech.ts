/** Live speech measures, computed in the browser from the running transcript (same rules as the backend). */
const FILLERS = /\b(um+|uh+|erm*|hmm+|you know|i mean|basically|actually|kind of|sort of|like,)/gi;

export const countWords = (s: string) => (s.match(/[\p{L}\p{N}']+/gu) ?? []).length;
export const countFillers = (s: string) => (s.match(FILLERS) ?? []).length;

export interface SpeechSignal { speaking: boolean; words: number; wpm: number | null; fillers: number }

export function speechSignal(text: string, startedAt: number | null): SpeechSignal {
  if (!startedAt) return { speaking: false, words: 0, wpm: null, fillers: 0 };
  const words = countWords(text);
  const sec = (Date.now() - startedAt) / 1000;
  return { speaking: true, words, wpm: sec >= 4 && words >= 4 ? Math.round(words / (sec / 60)) : null, fillers: countFillers(text) };
}
