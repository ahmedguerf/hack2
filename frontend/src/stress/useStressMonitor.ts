import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { api } from "../lib/api";
import { FeatureExtractor, loadModels, type StressSample } from "./detector";
import type { VoiceSignal } from "../lib/speech";

/** Posture and voice scores: 0-100, higher is better. null = not measured right now. */
export interface Axis { score: number | null; reasons: string[]; positives: string[] }
export interface StressResult {
  posture: Axis; voice: Axis;
  alert: boolean; faceCovered: boolean;
  alertBelow: { posture: number; voice: number };
  reasons: string[]; tip: string | null;
  tracking: { face: boolean; pose: boolean; hands: boolean };
}
export type Phase = "off" | "loading" | "calibrating" | "tracking" | "voice-only" | "error";

const SAMPLE_MS = 200;      // 5 camera samples / second
const CALIBRATE_MS = 6000;  // neutral posture baseline
const WINDOW_MS = 3000;     // analysis window
const ALERT_COOLDOWN = 20000;

/**
 * Composure coach.
 *  Camera on: MediaPipe face + pose + hands -> calibrate shoulders (6 s) -> every 3 s, posture + voice scores.
 *  Camera off: voice only, while the person speaks.
 * onAlert fires (at most every 20 s, immediately for a hidden face) when an axis drops below its alert level.
 */
export function useStressMonitor(
  video: RefObject<HTMLVideoElement>, cameraOn: boolean, onAlert?: (r: StressResult) => void,
  voice?: () => VoiceSignal | null,
) {
  const [phase, setPhase] = useState<Phase>("off");
  const [result, setResult] = useState<StressResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calibProgress, setCalibProgress] = useState(0);
  const data = useRef({ samples: [] as StressSample[], baseline: null as unknown, timeline: [] as { t: number; posture: number | null; voice: number | null }[], alerts: 0, lastAlert: 0, start: Date.now() });
  const onAlertRef = useRef(onAlert); onAlertRef.current = onAlert;
  const voiceRef = useRef(voice); voiceRef.current = voice;
  const [runId, setRunId] = useState(0);

  const analyse = useCallback(async (cancelled: () => boolean) => {
    const d = data.current;
    const v = voiceRef.current?.() ?? null;
    const win = d.samples.filter((s) => s.t >= Date.now() - WINDOW_MS);
    if (win.length < 5 && !v?.speaking) return;
    try {
      const r = await api<StressResult>("/stress/analyze", { body: { baseline: d.baseline, samples: win, voice: v } });
      if (cancelled()) return;
      setResult(r);
      if (r.posture.score != null || r.voice.score != null) d.timeline.push({ t: Date.now() - d.start, posture: r.posture.score, voice: r.voice.score });
      const cooldown = r.faceCovered ? 8000 : ALERT_COOLDOWN;
      if (r.alert && Date.now() - d.lastAlert > cooldown) {
        d.lastAlert = Date.now(); d.alerts++;
        onAlertRef.current?.(r);
      }
    } catch { /* transient */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;
    let sampler: number | undefined, analyzer: number | undefined;
    const d = data.current;
    d.samples = []; d.baseline = null;
    setResult(null); setError(null); setCalibProgress(0);

    if (!cameraOn) {
      setPhase("voice-only");
      analyzer = window.setInterval(() => analyse(isCancelled), WINDOW_MS);
      return () => { cancelled = true; clearInterval(analyzer); };
    }

    setPhase("loading");
    loadModels().then(({ face, pose, hand }) => {
      if (cancelled) return;
      const fx = new FeatureExtractor(face, pose, hand);
      const start = Date.now();
      setPhase("calibrating");
      sampler = window.setInterval(() => {
        const v = video.current;
        if (!v) return;
        try {
          const s = fx.sample(v);
          if (s) { d.samples.push(s); if (d.samples.length > 600) d.samples.splice(0, 100); }
        } catch (e) { console.warn(e); }
        if (!d.baseline) setCalibProgress(Math.min(1, (Date.now() - start) / CALIBRATE_MS));
      }, SAMPLE_MS);

      window.setTimeout(async () => {
        if (cancelled) return;
        try {
          const { baseline } = await api("/stress/calibrate", { body: { samples: d.samples } });
          if (cancelled) return;
          d.baseline = baseline;
          setPhase("tracking");
          analyzer = window.setInterval(() => analyse(isCancelled), WINDOW_MS);
        } catch (e) {
          if (!cancelled) { setError((e as Error).message); setPhase("error"); }
        }
      }, CALIBRATE_MS);
    }).catch(() => {
      if (!cancelled) { setError("Couldn't load the vision models (check your connection)."); setPhase("error"); }
    });

    return () => { cancelled = true; clearInterval(sampler); clearInterval(analyzer); };
  }, [cameraOn, video, runId, analyse]);

  /** Score one finished answer's voice (whole recording) and return the current posture. */
  const scoreAnswer = useCallback(async (v: VoiceSignal) => {
    try {
      const r = await api<StressResult>("/stress/analyze", { body: { baseline: null, samples: [], voice: v } });
      return { voice: r.voice.score, posture: result?.posture.score ?? null, voiceReasons: r.voice.reasons };
    } catch { return { voice: null, posture: result?.posture.score ?? null, voiceReasons: [] as string[] }; }
  }, [result]);

  const recalibrate = useCallback(() => setRunId((x) => x + 1), []);
  const snapshot = useCallback(() => {
    const d = data.current;
    return d.timeline.length ? { baseline: d.baseline ?? {}, timeline: d.timeline, alerts: d.alerts } : null;
  }, []);

  return { phase, result, error, calibProgress, recalibrate, snapshot, scoreAnswer };
}
