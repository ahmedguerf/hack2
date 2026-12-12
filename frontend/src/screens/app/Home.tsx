import { Link } from "react-router-dom";
import { ArrowRight, Bot, CalendarDays, Camera, CheckCircle2, Circle, Compass, Flame, MapPin, MessagesSquare, Users, Video } from "lucide-react";
import type { Suggestion } from "./Outings";
import { useAuth } from "../../app/AuthContext";
import { LEVEL_NAMES } from "../../app/AppShell";
import { Pill } from "../../components/Pill";
import { challengeLink } from "../../lib/challenges";
import { canUse } from "../../lib/access";
import { ProofUpload } from "../../components/ProofUpload";
import { useChallenges, useLive, useProgress } from "./useProgress";

type Plan = { scenario: string; topic: string | null; title: string; reason: string; tip: string };

export default function Home() {
  const { user } = useAuth();
  const { data: p } = useProgress();
  const { data: ch } = useChallenges();
  const { data: coach } = useLive<{ plan: Plan }>("/ai/coach");
  const plan = coach?.plan;
  const { data: out } = useLive<{ suggestions: Suggestion[] }>(canUse(user?.level, "outings") ? "/society/suggestions" : null);
  if (!user) return null;
  const pct = p?.nextLevel ? Math.min(100, (p.xp / p.nextLevel.minXp) * 100) : 100;

  const actions = [
    { to: "/app/sage", icon: Bot, title: "Talk with Sage", text: "A private, pressure-free conversation with voice." },
    { to: "/app/simulate", icon: Video, title: "Meeting simulation", text: "Interviews, presentations, debates — with a calm coach." },
    { to: "/app/community", icon: MessagesSquare, title: "Community", text: user.level >= 2 ? "Chat rooms with other members." : "Unlocks at Level 2." },
    { to: "/app/match", icon: Users, title: "Connect", text: user.level >= 2 ? "Meet people with shared interests." : "Unlocks at Level 2." },
    { to: "/app/outings", icon: MapPin, title: "Outings", text: user.level >= 2 ? "Films, events and activities around your interests." : "Unlocks at Level 2." },
    { to: "/app/events", icon: CalendarDays, title: "Community events", text: user.level >= 3 ? "Join or host a small group activity." : "Unlocks at Level 3." },
  ];

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Level {user.level} · {LEVEL_NAMES[user.level]}</p>
          <h1 className="page-title">Hi {user.display_name}, good to see you.</h1>
          <p className="page-sub">One small step today is enough.</p>
        </div>
        <Pill tone="white"><Flame size={14} color="#f97316" /> {user.streak}-day streak</Pill>
      </div>

      <div className="grid grid--3">
        <div className="card" style={{ gridColumn: "span 2" }}>
          <div className="row row--between">
            <h2 className="card__title">Today's challenges</h2>
            <Link to="/app/challenges" className="muted">See all</Link>
          </div>
          {ch?.challenges.map((c) => {
            const link = challengeLink(c);
            return (
              <div key={c.id} className="row" style={{ padding: "6px 0" }}>
                {c.status === "completed" ? <CheckCircle2 color="#1f7a52" /> : c.status === "awaiting_proof" ? <Camera color="#b7791f" /> : <Circle color="#9aa5b1" />}
                <div style={{ flex: 1 }}>
                  <p style={{ font: "600 14px/20px var(--font-ui)", textDecoration: c.status === "completed" ? "line-through" : undefined }}>{c.title}</p>
                  <p className="muted">{c.status === "awaiting_proof" ? "Done: add a photo to validate it" : c.status === "rejected" ? "Proof not validated" : c.description}</p>
                </div>
                <Pill tone="soft">+{c.xp} XP</Pill>
                {c.status === "awaiting_proof" && <ProofUpload c={c} compact />}
                {(!c.status || c.status === "todo") && (link ? <Link className="btn btn--secondary btn--sm" to={link}>Go</Link> : <Link className="btn btn--secondary btn--sm" to="/app/challenges">Do it</Link>)}
              </div>
            );
          }) ?? <p className="muted">Loading…</p>}
        </div>

        <div className="card card--soft">
          <h2 className="card__title">Your progress</h2>
          <p className="stat">{user.xp} XP</p>
          <div className="bar"><div className="bar__fill" style={{ width: `${pct}%` }} /></div>
          <p className="muted">
            {p?.nextLevel ? `${p.xpToNext} XP until Level ${p.nextLevel.level} (${p.nextLevel.name}) unlocks.` : "All levels unlocked."}
            {p && p.unlockedLevel > user.level && <> Level {p.unlockedLevel} is unlocked — move up when you feel ready.</>}
          </p>
          <p className="muted">{p?.badges.filter((b) => b.earned).length ?? 0} / {p?.badges.length ?? 0} badges earned</p>
          <Link to="/app/progress" className="btn btn--primary">View progress <ArrowRight size={16} /></Link>
        </div>
      </div>

      {plan && (
        <div className="card row" style={{ gap: 16, alignItems: "center" }}>
          <span className="tile tile--blue"><Compass size={22} /></span>
          <div style={{ flex: 1 }}>
            <p className="eyebrow">Your coach suggests</p>
            <h2 className="card__title">{plan.title}{plan.topic ? ` · ${plan.topic}` : ""}</h2>
            <p className="muted">{plan.reason} {plan.tip}</p>
          </div>
          <Link className="btn btn--primary" to={plan.scenario === "sage" ? "/app/sage" : `/app/simulate?scenario=${plan.scenario}${plan.topic ? `&topic=${encodeURIComponent(plan.topic)}` : ""}`}>
            Start <ArrowRight size={16} />
          </Link>
        </div>
      )}

      {!!out?.suggestions.length && (
        <div className="card">
          <div className="row row--between">
            <h2 className="card__title">This week for you</h2>
            <Link to="/app/outings" className="muted">All outings</Link>
          </div>
          <div className="grid grid--3">
            {out.suggestions.slice(0, 3).map((s) => (
              <Link key={s.id} to="/app/outings" className="mini-outing">
                {s.image ? <img src={s.image} alt="" /> : <span className="tile tile--blue"><MapPin size={18} /></span>}
                <span><strong>{s.title}</strong><br /><span className="muted">{s.why}</span></span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid--3">
        {actions.map((a) => (
          <Link key={a.to} to={a.to} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <span className="tile tile--blue"><a.icon size={22} /></span>
            <h3 className="card__title">{a.title}</h3>
            <p className="muted">{a.text}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
