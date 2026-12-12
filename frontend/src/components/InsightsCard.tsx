import { Sparkles } from "lucide-react";
import { useLive } from "../screens/app/useProgress";

export interface Insights { summary: string; highlights: string[]; next_step: string }

/** Output of the backend insights agent (patient or doctor view, depending on `path`). */
export function InsightsCard({ path, title = "AI insights" }: { path: string; title?: string }) {
  const { data, error } = useLive<{ insights: Insights }>(path);
  const ins = data?.insights;
  return (
    <div className="card card--soft">
      <h2 className="card__title"><Sparkles size={18} style={{ verticalAlign: -3 }} /> {title}</h2>
      {error ? <p className="error">{error}</p> : !ins ? <p className="muted">Analysing activity…</p> : (
        <>
          <p>{ins.summary}</p>
          <ul className="insights">{ins.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
          <p className="muted"><strong>Next step:</strong> {ins.next_step}</p>
        </>
      )}
    </div>
  );
}
