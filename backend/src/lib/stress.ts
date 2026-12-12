import { env } from "./env";

/**
 * Composure coach: two separate scores, 0-100 where HIGHER IS BETTER.
 *
 * POSTURE (webcam, MediaPipe face + pose + hands, computed in the browser, only numbers are sent):
 *   - shoulders raised towards the ears  -> bad      | shoulders low and relaxed -> good
 *   - hands closed / clenched (fists)    -> bad      | open hands while talking  -> good
 *   - hand covering the face             -> strong stress sign, immediate calm break
 *   - slouching / fidgeting              -> small penalty
 *   Shoulders are compared with the person's OWN neutral baseline (calibrated at the start).
 *
 * VOICE (microphone + live transcript, only while the person speaks):
 *   - speaking fast (words/min)          -> bad
 *   - repeating words ("I I I", "the the") -> bad
 *   - very low or very high pitch, or pitch rising well above their own usual pitch -> bad
 *   - very quiet (mumbling) or very loud -> bad
 *   - filler words                       -> small penalty
 *
 * A calm break is suggested when either score drops below its alert level, or when the face is hidden.
 * This is a wellbeing nudge, not a medical measurement.
 */

export interface StressSample {
  t: number;
  // face (kept for compatibility, not scored)
  blink: number; squint: number; browDown: number; mouthPress: number; jawOpen: number;
  // posture
  shoulderGap: number;    // (shoulder mid y - ear mid y) / shoulder width. Smaller => shoulders raised
  shoulderTilt: number;
  headDrop: number;       // smaller => slouching
  motion: number;         // fidgeting
  hands?: number;         // hands visible (0-2)
  handOpen?: number | null; // 0 = fist .. 1 = open palm (mean of visible hands)
  faceCovered?: boolean;  // a hand is over the face
  face: boolean; pose: boolean;
}

/** Measured while speaking (browser: Web Audio + live transcript). */
export interface VoiceSignal {
  speaking: boolean;
  words: number; wpm: number | null; repetitions: number; fillers: number;
  pitchHz: number | null;          // median fundamental frequency over the window
  pitchBaselineHz: number | null;  // the person's usual pitch (first seconds of speech)
  volumeDb: number | null;         // mean loudness while speaking, dBFS (-60 quiet .. 0 max)
}

type Stat = { mean: number; std: number };
export type Baseline = { shoulderGap: Stat; headDrop: Stat; motion: Stat; samples: number; poseSamples: number; faceSamples: number };

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const std = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const stat = (a: number[], floor: number): Stat => ({ mean: mean(a), std: Math.min(Math.max(std(a), floor), floor * 3) });
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function calibrate(samples: StressSample[]): Baseline {
  const pose = samples.filter((s) => s.pose), face = samples.filter((s) => s.face);
  return {
    shoulderGap: stat(pose.map((s) => s.shoulderGap), 0.03),
    headDrop: stat(pose.map((s) => s.headDrop), 0.04),
    motion: stat(face.map((s) => s.motion), 0.004),
    samples: samples.length, poseSamples: pose.length, faceSamples: face.length,
  };
}

export interface Axis { score: number | null; reasons: string[]; positives: string[] }
export interface StressResult {
  posture: Axis; voice: Axis;
  alert: boolean; faceCovered: boolean;
  alertBelow: { posture: number; voice: number };
  reasons: string[];          // what to work on now (both axes)
  tip: string | null;
  tracking: { face: boolean; pose: boolean; hands: boolean };
}

function postureAxis(b: Baseline | null, samples: StressSample[]): Axis & { faceCovered: boolean } {
  const pose = samples.filter((s) => s.pose), face = samples.filter((s) => s.face);
  const reasons: string[] = [], positives: string[] = [];
  const covered = samples.length > 0 && samples.filter((s) => s.faceCovered).length / samples.length >= 0.3;
  if (!pose.length && !face.length && !covered) return { score: null, reasons, positives, faceCovered: false };
  let score = 85;

  if (b && pose.length && b.poseSamples >= 5) {
    // shoulders: z > 0 means raised compared with the person's own neutral
    const z = (b.shoulderGap.mean - mean(pose.map((s) => s.shoulderGap))) / b.shoulderGap.std;
    if (z > 1) { score -= Math.min(45, (z - 1) * 15); reasons.push(z > 2.5 ? "Shoulders very raised" : "Shoulders raised"); }
    else if (z < -0.5) { score += 10; positives.push("Shoulders low and relaxed"); }
    const slouch = (b.headDrop.mean - mean(pose.map((s) => s.headDrop))) / b.headDrop.std;
    if (slouch > 2) { score -= Math.min(10, (slouch - 2) * 5); reasons.push("Slouching"); }
  }
  if (b && face.length && b.faceSamples >= 5) {
    const fidget = (mean(face.map((s) => s.motion)) - b.motion.mean) / b.motion.std;
    if (fidget > 2.5) { score -= Math.min(10, (fidget - 2.5) * 4); reasons.push("Fidgeting"); }
  }

  // hands
  const withHands = samples.filter((s) => (s.hands ?? 0) > 0 && s.handOpen != null && !s.faceCovered);
  if (withHands.length >= Math.max(3, samples.length * 0.25)) {
    const open = mean(withHands.map((s) => s.handOpen!));
    if (open < 0.35) { score -= 25; reasons.push("Hands closed / clenched"); }
    else if (open > 0.6) { score += 10; positives.push("Open hands"); }
  }

  if (covered) { score -= 60; reasons.unshift("Hiding the face with a hand"); }
  return { score: Math.round(clamp(score)), reasons, positives, faceCovered: covered };
}

function voiceAxis(v?: VoiceSignal | null): Axis {
  const reasons: string[] = [], positives: string[] = [];
  if (!v?.speaking) return { score: null, reasons, positives };
  let score = 90;
  let measured = false;

  if (v.wpm && v.words >= 6) {
    measured = true;
    if (v.wpm > 165) { score -= Math.min(40, (v.wpm - 165) * 0.8); reasons.push(`Speaking fast (${v.wpm} words/min)`); }
    else if (v.wpm >= 110) positives.push("Calm pace");
  }
  if (v.words >= 5) {
    measured = true;
    const per100 = (v.repetitions / v.words) * 100;
    if (v.repetitions >= 1 && per100 >= 3) { score -= Math.min(30, per100 * 3); reasons.push(`Repeating words (${v.repetitions}×)`); }
    if (v.fillers >= 3 && v.fillers / v.words > 0.06) { score -= 10; reasons.push(`Filler words (${v.fillers})`); }
  }
  if (v.pitchHz) {
    measured = true;
    const base = v.pitchBaselineHz;
    if (v.pitchHz < 80) { score -= Math.min(25, (80 - v.pitchHz) * 1.2); reasons.push("Very low tone"); }
    else if (v.pitchHz > 300) { score -= Math.min(35, (v.pitchHz - 300) * 0.4); reasons.push("Very high-pitched tone"); }
    else if (base && v.pitchHz > base * 1.25) { score -= Math.min(30, ((v.pitchHz / base) - 1.25) * 120 + 10); reasons.push("Voice higher than usual (tense)"); }
    else if (base && v.pitchHz < base * 0.75) { score -= 10; reasons.push("Voice lower than usual"); }
    else if (base) positives.push("Steady tone");
  }
  if (v.volumeDb != null) {
    measured = true;
    if (v.volumeDb < -45) { score -= Math.min(25, (-45 - v.volumeDb) * 2); reasons.push("Speaking very quietly"); }
    else if (v.volumeDb > -8) { score -= 15; reasons.push("Speaking very loudly"); }
  }
  return { score: measured ? Math.round(clamp(score)) : null, reasons, positives };
}

const TIPS = {
  face: "You covered your face, which usually means it's a lot right now. That's okay. Let's pause: breathe in for four, out for six.",
  shoulders: "Let your shoulders drop away from your ears. Roll them back once, and breathe out slowly.",
  hands: "Open your hands and rest them on your lap or the table, palms relaxed. Take a slow breath.",
  fast: "You're speaking quickly. Pause, breathe in for four and out for six, then continue slowly.",
  repeat: "Take a breath before the next sentence. It's fine to pause and find the words.",
  pitch: "Your voice is tense. Breathe out slowly, drop your shoulders, and let your voice come from lower down.",
  quiet: "Take a breath and speak a little louder: your words deserve to be heard.",
  default: "Take a slow breath in for four seconds, and out for six. There's no rush.",
};

export function analyze(baseline: Baseline | null, samples: StressSample[], voice?: VoiceSignal | null): StressResult {
  const p = postureAxis(baseline, samples);
  const v = voiceAxis(voice);
  const alertBelow = { posture: env.postureAlert, voice: env.voiceAlert };
  const lowPosture = p.score != null && p.score < alertBelow.posture;
  const lowVoice = v.score != null && v.score < alertBelow.voice;
  const alert = p.faceCovered || lowPosture || lowVoice;

  let tip: string | null = null;
  if (alert) {
    const r = [...p.reasons, ...v.reasons].join(" ").toLowerCase();
    tip = p.faceCovered ? TIPS.face
      : lowVoice && /fast/.test(r) ? TIPS.fast
        : lowVoice && /repeat/.test(r) ? TIPS.repeat
          : lowVoice && /tone|voice/.test(r) ? TIPS.pitch
            : lowVoice && /quiet/.test(r) ? TIPS.quiet
              : /shoulder/.test(r) ? TIPS.shoulders
                : /hands/.test(r) ? TIPS.hands : TIPS.default;
  }
  return {
    posture: { score: p.score, reasons: p.reasons, positives: p.positives },
    voice: v,
    alert, faceCovered: p.faceCovered, alertBelow,
    reasons: [...p.reasons, ...v.reasons].slice(0, 4),
    tip,
    tracking: { face: samples.some((s) => s.face), pose: samples.some((s) => s.pose), hands: samples.some((s) => (s.hands ?? 0) > 0) },
  };
}

/** Averages for a session timeline ({t, posture, voice}). */
export function summarise(timeline: { posture: number | null; voice: number | null }[]) {
  const ps = timeline.map((x) => x.posture).filter((x): x is number => x != null);
  const vs = timeline.map((x) => x.voice).filter((x): x is number => x != null);
  const avgPosture = ps.length ? Math.round(mean(ps)) : null;
  const avgVoice = vs.length ? Math.round(mean(vs)) : null;
  const overall = timeline.map((x) => (x.posture != null && x.voice != null ? (x.posture + x.voice) / 2 : x.posture ?? x.voice)).filter((x): x is number => x != null);
  return { avgPosture, avgVoice, avgOverall: overall.length ? Math.round(mean(overall)) : null, lowest: overall.length ? Math.round(Math.min(...overall)) : null };
}
