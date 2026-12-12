import type { StressSession } from "./types";

/** Sessions measured with the posture/voice coach (older "tension" sessions are ignored). */
export const composureSessions = (s: StressSession[]) => s.filter((x) => x.avg_posture != null || x.avg_voice != null);

const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);

export function composureStats(stress: StressSession[]) {
  const c = composureSessions(stress);
  return {
    avgPosture: avg(c.map((s) => s.avg_posture).filter((x): x is number => x != null)),
    avgVoice: avg(c.map((s) => s.avg_voice).filter((x): x is number => x != null)),
  };
}

export const composureTrend = (stress: StressSession[]) =>
  composureSessions(stress).slice(0, 15).reverse()
    .map((s) => ({ date: s.created_at, posture: s.avg_posture ?? null, voice: s.avg_voice ?? null, scenario: s.scenario, alerts: s.alerts }));
