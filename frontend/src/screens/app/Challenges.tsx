import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock } from "lucide-react";
import { api } from "../../lib/api";
import { challengeLink } from "../../lib/challenges";
import { useToasts } from "../../app/Toasts";
import { Pill } from "../../components/Pill";
import { Button } from "../../components/Button";
import { BadgeIcon } from "../../components/BadgeIcon";
import type { Challenge, ProgressDelta } from "../../lib/types";
import { useChallenges, useProgress } from "./useProgress";

function ManualChallenge({ c }: { c: Challenge }) {
  const [text, setText] = useState("");
  const { progress, toast } = useToasts();
  const done = async () => {
    try { progress(await api<ProgressDelta>(`/challenges/${c.id}/complete`, { body: { note: text } })); }
    catch (e) { toast((e as Error).message); }
  };
  return (
    <div className="stack">
      <textarea className="textarea" rows={2} placeholder="Today I…" value={text} onChange={(e) => setText(e.target.value)} />
      <Button variant="soft" disabled={text.trim().length < 3} onClick={done}>Mark as done</Button>
    </div>
  );
}

export default function Challenges() {
  const { data } = useChallenges();
  const { data: p } = useProgress();
  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Daily missions · {data?.date}</p>
          <h1 className="page-title">Daily challenges</h1>
          <p className="page-sub">New challenges every day, adapted to your level. They're optional — do the ones that feel right.</p>
        </div>
      </div>
      <div className="grid grid--2">
        {data?.challenges.map((c) => {
          const link = challengeLink(c);
          return (
            <div key={c.id} className="card" style={c.completed ? { background: "#eefaf3" } : undefined}>
              <div className="row row--between">
                <Pill tone="mist">{c.category}</Pill>
                <Pill tone={c.completed ? "soft" : "ink"}>{c.completed ? "Completed" : `+${c.xp} XP`}</Pill>
              </div>
              <h2 className="card__title">{c.completed ? <CheckCircle2 color="#1f7a52" /> : <Clock size={20} />}{c.title}</h2>
              <p className="muted">{c.description}</p>
              {!c.completed && (c.manual ? <ManualChallenge c={c} /> : link && <Link className="btn btn--primary" to={link}>Start</Link>)}
              {!c.completed && !c.manual && <p className="muted" style={{ fontSize: 12 }}>Completes automatically when you do it.</p>}
            </div>
          );
        })}
      </div>
      <div className="card">
        <h2 className="card__title">Badges</h2>
        <div className="grid grid--4">
          {p?.badges.map((b) => (
            <div key={b.id} className={`badge ${b.earned ? "" : "badge--locked"}`} title={b.description}>
              <span className="badge__icon"><BadgeIcon name={b.icon} /></span>
              <span className="badge__title">{b.title}</span>
              <span className="muted" style={{ fontSize: 12 }}>{b.description}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
