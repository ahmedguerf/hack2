export type ComposurePoint = { date: string; posture: number | null; voice: number | null; scenario: string; alerts: number };

/** Two bars per session (posture, voice): 0-100, higher is better. */
export function ComposureTrend({ data, names = {}, empty }: { data: ComposurePoint[]; names?: Record<string, string>; empty: string }) {
  if (!data.length) return <p className="muted">{empty}</p>;
  return (
    <>
      <div className="spark spark--pairs">
        {data.map((s, i) => (
          <div key={i} className="spark__pair" title={`${names[s.scenario] ?? s.scenario} · ${new Date(s.date).toLocaleDateString()} · posture ${s.posture ?? "—"}, voice ${s.voice ?? "—"}${s.alerts ? `, ${s.alerts} calm breaks` : ""}`}>
            <div className="spark__bar spark__bar--posture" style={{ height: `${Math.max(4, s.posture ?? 0)}%`, opacity: s.posture == null ? 0.25 : 1 }} />
            <div className="spark__bar spark__bar--voice" style={{ height: `${Math.max(4, s.voice ?? 0)}%`, opacity: s.voice == null ? 0.25 : 1 }} />
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 14 }}>
        <span className="legend"><i className="spark__bar--posture" /> Posture</span>
        <span className="legend"><i className="spark__bar--voice" /> Voice</span>
      </div>
    </>
  );
}

/** "posture 72 · voice 64" for a session, if it was measured. */
export function composureLabel(feedback: { composure?: { posture: number | null; voice: number | null } } | null | undefined) {
  const c = feedback?.composure;
  if (!c || (c.posture == null && c.voice == null)) return "";
  return [c.posture != null && `posture ${c.posture}`, c.voice != null && `voice ${c.voice}`].filter(Boolean).join(" · ");
}
