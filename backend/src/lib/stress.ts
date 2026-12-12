import { env } from "./env";

/**
 * Stress estimation from webcam features, computed against the user's OWN neutral baseline.
 *
 * The browser runs MediaPipe (face landmarker with blendshapes + pose landmarker) and sends one
 * sample every ~200 ms. During the first seconds of a session we calibrate a personal baseline
 * (mean + std per feature). Afterwards every ~3 s window is scored: each feature's deviation from
 * baseline in the "stressed" direction becomes a z-score. Deviations within 1 std are ignored (normal
 * variation); the 3 strongest weighted signals are summed and mapped to 0-100 with a saturating curve,
 * so ONE clear sign (e.g. shoulders raised) is enough to raise the score, instead of being averaged away
 * by the features that stayed calm.
 * Speech adds two signals measured while the user talks: speaking rate (words/min) and filler words.
 *
 * This is a wellbeing nudge, not a medical measurement.
 */
export interface StressSample {
  t: number;              // ms timestamp
  blink: number;          // 0..1 avg eyeBlinkLeft/Right
  squint: number;         // 0..1 avg eyeSquint
  browDown: number;       // 0..1 avg browDown (frowning)
  mouthPress: number;     // 0..1 avg mouthPress + mouthRollLower (lip tension)
  jawOpen: number;        // 0..1
  shoulderGap: number;    // (shoulder midpoint y - ear midpoint y) / shoulder width. Smaller => shoulders raised
  shoulderTilt: number;   // |left shoulder y - right shoulder y| / shoulder width
  headDrop: number;       // (shoulder mid y - nose y) / shoulder width. Smaller => head dropped / slouching
  motion: number;         // nose displacement since previous frame / shoulder width (fidgeting)
  face: boolean;          // face detected
  pose: boolean;          // shoulders detected
}

type VisualFeature = "blinkRate" | "squint" | "browDown" | "mouthPress" | "shoulderGap" | "shoulderTilt" | "headDrop" | "motion";
type Feature = VisualFeature | "speechRate" | "fillers";
type Stat = { mean: number; std: number };
export type Baseline = Record<VisualFeature, Stat> & { samples: number; faceSamples?: number; poseSamples?: number };

/** Measured by the browser while the user speaks (live transcript): pace and filler words. */
export interface SpeechSignal { speaking: boolean; words: number; wpm: number | null; fillers: number }

/** direction +1: higher than baseline = more stress; -1: lower = more stress */
const FEATURES: Record<VisualFeature, { weight: number; dir: 1 | -1; floor: number; reason: string }> = {
  blinkRate:    { weight: 1.2, dir: 1,  floor: 6,     reason: "You're blinking faster than usual" },
  squint:       { weight: 0.6, dir: 1,  floor: 0.05,  reason: "Your eyes look tense" },
  browDown:     { weight: 0.8, dir: 1,  floor: 0.05,  reason: "Your brow is furrowed" },
  mouthPress:   { weight: 1.0, dir: 1,  floor: 0.05,  reason: "Your lips/jaw look tight" },
  shoulderGap:  { weight: 1.4, dir: -1, floor: 0.03,  reason: "Your shoulders are raised" },
  shoulderTilt: { weight: 0.5, dir: 1,  floor: 0.03,  reason: "Your posture is uneven" },
  headDrop:     { weight: 0.8, dir: -1, floor: 0.04,  reason: "You're leaning in / slouching" },
  motion:       { weight: 0.9, dir: 1,  floor: 0.004, reason: "You're fidgeting more than usual" },
};

const TIPS: Record<Feature | "default", string> = {
  speechRate: "You're speaking quickly. Let's pause: breathe in for four, out for six, then finish your sentence slowly. There's no rush.",
  fillers: "Let's pause for a breath. A short silence is better than 'um': take your time to find the words.",
  blinkRate: "Let your eyes rest for a moment. Soften your gaze and take a slow breath in for four, out for six.",
  squint: "Relax the muscles around your eyes. Breathe in slowly, and let your face soften as you breathe out.",
  browDown: "Try relaxing your forehead. A slow breath in… and out. You're doing fine.",
  mouthPress: "Unclench your jaw and let your lips part slightly. Breathe in for four, out for six.",
  shoulderGap: "Let your shoulders drop away from your ears. Roll them back once, and breathe out slowly.",
  shoulderTilt: "Sit evenly with both feet on the floor. Take one calm breath.",
  headDrop: "Sit back a little and lengthen your neck. Take a calm breath — there's no rush.",
  motion: "Rest your hands for a moment. Take one slow breath — pausing before you speak is completely fine.",
  default: "Take a slow breath in for four seconds, and out for six. There's no rush — keep calm, you're doing well.",
};

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const std = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

/** Blinks per minute: count rising edges over 0.5 in the blink signal. */
function blinkRate(samples: StressSample[]) {
  if (samples.length < 2) return 0;
  let blinks = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1].blink < 0.5 && samples[i].blink >= 0.5) blinks++;
  const minutes = Math.max((samples[samples.length - 1].t - samples[0].t) / 60000, 1 / 60);
  return blinks / minutes;
}

function featureValues(samples: StressSample[]): Record<Exclude<VisualFeature, "blinkRate">, number[]> {
  const face = samples.filter((s) => s.face), pose = samples.filter((s) => s.pose);
  return {
    squint: face.map((s) => s.squint), browDown: face.map((s) => s.browDown), mouthPress: face.map((s) => s.mouthPress),
    shoulderGap: pose.map((s) => s.shoulderGap), shoulderTilt: pose.map((s) => s.shoulderTilt),
    headDrop: pose.map((s) => s.headDrop), motion: face.map((s) => s.motion),
  };
}

export function calibrate(samples: StressSample[]): Baseline {
  const v = featureValues(samples);
  // split calibration into ~3 s chunks to estimate the natural variation of blink rate
  const chunks: number[] = [];
  for (let i = 0; i < samples.length; i += 15) chunks.push(blinkRate(samples.slice(i, i + 15)));
  const b = { samples: samples.length, faceSamples: samples.filter((s) => s.face).length, poseSamples: samples.filter((s) => s.pose).length } as Baseline;
  b.blinkRate = { mean: blinkRate(samples), std: std(chunks) };
  for (const k of Object.keys(v) as (keyof typeof v)[]) b[k] = { mean: mean(v[k]), std: std(v[k]) };
  return b;
}

export interface StressResult {
  score: number; alert: boolean; threshold: number;
  reasons: string[]; tip: string | null;
  contributions: Partial<Record<Feature, number>>;
  tracking: { face: boolean; pose: boolean };
}

const SPEECH_WEIGHT = { speechRate: 1.1, fillers: 0.7 };
const MAX_STD_FACTOR = 3; // a fidgety calibration must not make the detector blind

export function analyze(baseline: Baseline, samples: StressSample[], speech?: SpeechSignal | null): StressResult {
  const v = featureValues(samples);
  const current: Partial<Record<VisualFeature, number | null>> = { blinkRate: v.squint.length ? blinkRate(samples) : null };
  for (const k of Object.keys(v) as (keyof typeof v)[]) current[k] = v[k].length ? mean(v[k]) : null;

  const contributions: Partial<Record<Feature, number>> = {};
  const effective: [Feature, number][] = [];
  for (const [k, cfg] of Object.entries(FEATURES) as [VisualFeature, (typeof FEATURES)[VisualFeature]][]) {
    const x = current[k];
    const base = baseline[k];
    if (x == null || !base) continue;
    const sd = Math.min(Math.max(base.std, cfg.floor), cfg.floor * MAX_STD_FACTOR);
    const z = Math.min(4, Math.max(0, (cfg.dir * (x - base.mean)) / sd));
    contributions[k] = Math.round(z * 100) / 100;
    effective.push([k, cfg.weight * Math.max(0, z - 1)]);
  }

  // speech: absolute references (calm conversational pace is ~120-150 words/min)
  const speechReasons: Partial<Record<Feature, string>> = {};
  if (speech?.speaking && speech.words >= 6 && speech.wpm) {
    const z = Math.min(4, Math.max(0, (speech.wpm - 150) / 20));
    contributions.speechRate = Math.round(z * 100) / 100;
    effective.push(["speechRate", SPEECH_WEIGHT.speechRate * Math.max(0, z - 1)]);
    speechReasons.speechRate = `You're speaking fast (${speech.wpm} words/min)`;
  }
  if (speech?.speaking && speech.words >= 10) {
    const rate = speech.fillers / speech.words;
    const z = Math.min(4, Math.max(0, (rate - 0.03) / 0.025));
    contributions.fillers = Math.round(z * 100) / 100;
    effective.push(["fillers", SPEECH_WEIGHT.fillers * Math.max(0, z - 1)]);
    speechReasons.fillers = `Many filler words (${speech.fillers} in ${speech.words} words)`;
  }

  const top = effective.sort((a, b) => b[1] - a[1]).slice(0, 3);
  const sum = top.reduce((a, [, e]) => a + e, 0);
  const score = Math.round(100 * (1 - Math.exp(-sum / 3)));
  const ranked = (Object.entries(contributions) as [Feature, number][]).filter(([, z]) => z >= 1.5).sort((a, b) => b[1] - a[1]);
  const alert = score >= env.stressThreshold;
  const reason = (k: Feature) => speechReasons[k] ?? FEATURES[k as VisualFeature]?.reason ?? k;
  return {
    score, alert, threshold: env.stressThreshold,
    reasons: ranked.slice(0, 3).map(([k]) => reason(k)),
    tip: alert ? TIPS[ranked[0]?.[0] ?? "default"] : null,
    contributions,
    tracking: { face: samples.some((s) => s.face), pose: samples.some((s) => s.pose) },
  };
}
