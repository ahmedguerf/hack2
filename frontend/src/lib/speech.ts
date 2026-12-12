/** Live speech measures, computed in the browser from the running transcript (same rules as the backend). */
const FILLERS = /\b(um+|uh+|erm*|hmm+|you know|i mean|basically|actually|kind of|sort of|like,)/gi;

export const countWords = (s: string) => (s.match(/[\p{L}\p{N}']+/gu) ?? []).length;
export const countFillers = (s: string) => (s.match(FILLERS) ?? []).length;

/** Same word (or two-word group) twice in a row: "I I", "the the", "I think I think". */
export function countRepetitions(s: string): number {
  const w = (s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).filter((x) => !/^(um+|uh+|erm*|hmm+)$/.test(x));
  let n = 0;
  for (let i = 1; i < w.length; i++) {
    if (w[i] === w[i - 1] && !/^(very|so|no|bye|ha|really)$/.test(w[i])) n++;
    else if (i >= 3 && w[i] === w[i - 2] && w[i - 1] === w[i - 3] && w[i] !== w[i - 1]) n++;
  }
  return n;
}

/** What the backend scores for the voice axis. */
export interface VoiceSignal {
  speaking: boolean; words: number; wpm: number | null; repetitions: number; fillers: number;
  pitchHz: number | null; pitchBaselineHz: number | null; volumeDb: number | null;
}

/**
 * `speakingMs` is the time actually spent talking (first word -> last word), measured from the audio:
 * silences before the first word and before auto-send don't dilute the pace.
 */
export function voiceSignal(text: string, speakingMs: number, audio?: { pitchHz: number | null; pitchBaselineHz: number | null; volumeDb: number | null } | null): VoiceSignal {
  const words = countWords(text);
  const sec = speakingMs / 1000;
  return {
    speaking: speakingMs > 0, words, wpm: sec >= 3 && words >= 5 ? Math.round(words / (sec / 60)) : null,
    repetitions: countRepetitions(text), fillers: countFillers(text),
    pitchHz: audio?.pitchHz ?? null, pitchBaselineHz: audio?.pitchBaselineHz ?? null, volumeDb: audio?.volumeDb ?? null,
  };
}
