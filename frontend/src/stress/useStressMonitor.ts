import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { api } from "../lib/api";
import { FeatureExtractor, loadModels, type StressSample } from "./detector";
import type { SpeechSignal } from "../lib/speech";

export interface StressResult {
  score: number; alert: boolean; threshold: number; reasons: string[]; tip: string | null;
  contributions?: Record<string, number>;
  tracking: { face: boolean; pose: boolean };
}
export type Phase = "off" | "loading" | "calibrating" | "tracking" | "error";

const SAMPLE_MS = 200;      // 5 samples / second
const CALIBRATE_MS = 6000;  // neutral baseline
const WINDOW_MS = 3000;     // analysis window
const ALERT_COOLDOWN = 25000;

/**
 * Runs the webcam stress pipeline:
 *  1. load MediaPipe models, 2. calibrate a personal neutral baseline (backend),
 *  3. every 3 s send the last window to the backend, which scores it against the baseline.
 * Each window also carries the live speech signal (pace, filler words) when the user is talking.
 * When the score crosses the threshold, onAlert is called (at most every 25 s).
 */
export function useStressMonitor(
  video: RefObject<HTMLVideoElement>, enabled: boolean, onAlert?: (r: StressResult) => void,
  speech?: RefObject<SpeechSignal | null>,
) {
  const [phase, setPhase] = useState<Phase>("off");
  const [result, setResult] = useState<StressResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calibProgress, setCalibProgress] = useState(0);
  const data = useRef({ samples: [] as StressSample[], baseline: null as unknown, timeline: [] as { t: number; score: number }[], alerts: 0, lastAlert: 0, start: 0 });
  const onAlertRef = useRef(onAlert);
  onAlertRef.current = onAlert;
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (!enabled) { setPhase("off"); return; }
    let cancelled = false;
    let sampler: number | undefined, analyzer: number | undefined;
    const d = data.current;
    d.samples = []; d.baseline = null; d.timeline = []; d.alerts = 0; d.lastAlert = 0;
    setResult(null); setError(null); setCalibProgress(0); setPhase("loading");

    loadModels().then(({ face, pose }) => {
      if (cancelled) return;
      const fx = new FeatureExtractor(face, pose);
      d.start = Date.now();
      setPhase("calibrating");
      sampler = window.setInterval(() => {
        const v = video.current;
        if (!v) return;
        try {
          const s = fx.sample(v);
          if (s) { d.samples.push(s); if (d.samples.length > 600) d.samples.splice(0, 100); }
        } catch (e) { console.warn(e); }
        if (!d.baseline) setCalibProgress(Math.min(1, (Date.now() - d.start) / CALIBRATE_MS));
      }, SAMPLE_MS);

      window.setTimeout(async () => {
        if (cancelled) return;
        try {
          const { baseline } = await api("/stress/calibrate", { body: { samples: d.samples } });
          if (cancelled) return;
          d.baseline = baseline;
          setPhase("tracking");
          analyzer = window.setInterval(async () => {
            const cutoff = Date.now() - WINDOW_MS;
            const win = d.samples.filter((s) => s.t >= cutoff);
            if (win.length < 5) return;
            try {
              const r = await api<StressResult>("/stress/analyze", { body: { baseline: d.baseline, samples: win, speech: speech?.current ?? null } });
              if (cancelled) return;
              setResult(r);
              d.timeline.push({ t: Date.now() - d.start, score: r.score });
              if (r.alert && Date.now() - d.lastAlert > ALERT_COOLDOWN) {
                d.lastAlert = Date.now(); d.alerts++;
                onAlertRef.current?.(r);
              }
            } catch { /* transient */ }
          }, WINDOW_MS);
        } catch (e) {
          if (!cancelled) { setError((e as Error).message); setPhase("error"); }
        }
      }, CALIBRATE_MS);
    }).catch(() => {
      if (!cancelled) { setError("Couldn't load the vision models (check your connection)."); setPhase("error"); }
    });

    return () => { cancelled = true; clearInterval(sampler); clearInterval(analyzer); };
  }, [enabled, video, runId, speech]);

  const recalibrate = useCallback(() => setRunId((x) => x + 1), []);
  const snapshot = useCallback(() => {
    const d = data.current;
    return d.baseline ? { baseline: d.baseline, timeline: d.timeline, alerts: d.alerts } : null;
  }, []);

  return { phase, result, error, calibProgress, recalibrate, snapshot };
}
