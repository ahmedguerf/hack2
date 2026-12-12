import { Link } from "react-router-dom";
import { Camera, CheckCircle2, Clock, XCircle } from "lucide-react";
import { challengeLink, DIFFICULTY_COLOR, DIFFICULTY_LABEL } from "../../lib/challenges";
import { Pill } from "../../components/Pill";
import { ProofImage, ProofUpload } from "../../components/ProofUpload";
import { BadgeIcon } from "../../components/BadgeIcon";
import { useChallenges, useProgress } from "./useProgress";

const STATUS: Record<string, { label: string; tone: "soft" | "ink" | "mist" }> = {
  completed: { label: "Validated", tone: "soft" },
  awaiting_proof: { label: "Photo needed", tone: "mist" },
  rejected: { label: "Proof rejected", tone: "mist" },
};

export default function Challenges() {
  const { data } = useChallenges();
  const { data: p } = useProgress();
  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Daily missions · {data?.date}</p>
          <h1 className="page-title">Daily challenges</h1>
          <p className="page-sub">New challenges every day, matched to your level: easy at Level 1, medium at Level 2, harder at Level 3. They're optional — do the ones that feel right. When you've done one, send a photo as proof to validate it and earn the XP.</p>
        </div>
      </div>
      <div className="grid grid--2">
        {data?.challenges.map((c) => {
          const link = challengeLink(c);
          const status = c.status ?? (c.completed ? "completed" : "todo");
          const st = STATUS[status];
          return (
            <div key={c.id} className="card" style={status === "completed" ? { background: "#eefaf3" } : status === "awaiting_proof" ? { background: "#fff8ec" } : undefined}>
              <div className="row row--between">
                <span className="row" style={{ gap: 6 }}>
                  {c.difficulty && <span className="difficulty" style={{ color: DIFFICULTY_COLOR[c.difficulty], borderColor: DIFFICULTY_COLOR[c.difficulty] }}>{DIFFICULTY_LABEL[c.difficulty]}</span>}
                  <Pill tone="mist">{c.category}</Pill>
                </span>
                <Pill tone={st?.tone ?? "ink"}>{st ? `${st.label}${status === "completed" ? ` · +${c.xp} XP` : ""}` : `+${c.xp} XP`}</Pill>
              </div>
              <h2 className="card__title">
                {status === "completed" ? <CheckCircle2 color="#1f7a52" /> : status === "awaiting_proof" ? <Camera size={20} color="#b7791f" /> : status === "rejected" ? <XCircle size={20} color="#b42318" /> : <Clock size={20} />}{c.title}
              </h2>
              <p className="muted">{c.description}</p>
              {status === "completed" && c.proofId && <ProofImage id={c.proofId} />}
              {status === "awaiting_proof" && <p className="muted" style={{ fontSize: 13 }}>Done! Send a photo that shows it (a screenshot, a place, a ticket…) to validate it.</p>}
              {status === "rejected" && <p className="muted" style={{ fontSize: 13 }}>Your therapist didn't validate this proof. You can try again tomorrow.</p>}
              {status === "todo" && !c.manual && link && <Link className="btn btn--primary" to={link}>Start</Link>}
              {status === "todo" && !c.manual && <p className="muted" style={{ fontSize: 12 }}>When you've done it in the app, add a photo to validate it.</p>}
              {(status === "awaiting_proof" || (status === "todo" && (c.manual || !c.event))) && <ProofUpload c={c} />}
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
