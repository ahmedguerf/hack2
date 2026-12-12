import { Lock } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import { BadgeIcon } from "../../components/BadgeIcon";
import { InsightsCard } from "../../components/InsightsCard";
import type { Me } from "../../lib/types";
import { useProgress } from "./useProgress";

const SCENARIO_NAMES: Record<string, string> = { job_interview: "Job interview", presentation: "Presentation", group_discussion: "Group discussion", debate: "Debate", small_talk: "Small talk", sage: "Chat with Sage" };

export default function Progress() {
  const { setUser, config } = useAuth();
  const { toast } = useToasts();
  const { data: p, reload } = useProgress();
  if (!p) return <p className="muted">Loading…</p>;
  const threshold = config?.stressThreshold ?? 60;

  const switchLevel = async (level: number) => {
    try {
      const r = await api<{ user: Me }>("/progress/level", { body: { level } });
      setUser(r.user); reload();
      toast(`You're now at Level ${level}. Community rooms and matches follow your level.`);
    } catch (e) { toast((e as Error).message); }
  };

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Your journey</p>
          <h1 className="page-title">Progress & badges</h1>
          <p className="page-sub">Progress is voluntary: you choose when to move to a level you've unlocked — and you can always go back.</p>
        </div>
        <Pill tone="ink">{p.xp} XP · {p.streak}-day streak</Pill>
      </div>

      <div className="grid grid--3">
        {p.levels.map((l) => {
          const unlocked = l.level <= p.unlockedLevel;
          const current = l.level === p.level;
          return (
            <div key={l.level} className={`card level ${current ? "level--current" : ""} ${unlocked ? "" : "level--locked"}`}>
              <div className="row row--between">
                <Pill tone={current ? "ink" : "soft"}>Level {l.level}</Pill>
                {!unlocked && <Lock size={16} />}
              </div>
              <h2 className="card__title">{l.name}</h2>
              <p className="muted">{l.description}</p>
              <p className="muted">{unlocked ? "Unlocked" : `Unlocks at ${l.minXp} XP (${l.minXp - p.xp} to go)`}</p>
              {unlocked && !current && <Button variant="secondary" onClick={() => switchLevel(l.level)}>{l.level > p.level ? "I'm ready — move up" : "Go back to this level"}</Button>}
              {current && <Pill tone="mist">You are here</Pill>}
            </div>
          );
        })}
      </div>

      <InsightsCard path="/progress/insights" title="Your journey, summarised" />

      <div className="grid grid--4">
        <div className="card"><p className="muted">Challenges done</p><p className="stat">{p.stats.challengesCompleted}</p></div>
        <div className="card"><p className="muted">Simulations</p><p className="stat">{p.stats.simulations}</p></div>
        <div className="card"><p className="muted">Sage conversations</p><p className="stat">{p.stats.chats}</p></div>
        <div className="card"><p className="muted">Average stress score</p><p className="stat">{p.stats.avgStress ?? "—"}</p></div>
      </div>

      <div className="grid grid--2">
        <div className="card">
          <h2 className="card__title">Stress during simulations</h2>
          <p className="muted">Average score per session (0–100, relative to your own calm baseline). Orange bars went above your threshold of {threshold}.</p>
          {p.stressTrend.length ? (
            <div className="spark">
              {p.stressTrend.map((s, i) => (
                <div key={i} className={`spark__bar ${s.avg >= threshold ? "spark__bar--high" : ""}`} style={{ height: `${Math.max(4, s.avg)}%` }}
                  title={`${SCENARIO_NAMES[s.scenario] ?? s.scenario} · ${new Date(s.date).toLocaleDateString()} · avg ${s.avg}, peak ${s.peak}`} />
              ))}
            </div>
          ) : <p className="muted">Turn on the calm coach in a simulation to see your trend here.</p>}
        </div>
        <div className="card">
          <h2 className="card__title">Recent sessions</h2>
          {p.recentSessions.length ? p.recentSessions.map((s) => (
            <div key={s.id} className="row" style={{ alignItems: "flex-start" }}>
              <Pill tone="mist">{SCENARIO_NAMES[s.scenario] ?? s.scenario}</Pill>
              <div style={{ flex: 1 }}>
                <p className="muted">{new Date(s.created_at).toLocaleString()}{s.avg_stress != null && ` · stress ${s.avg_stress}`}</p>
                {s.feedback?.summary && <p style={{ font: "400 13px/19px var(--font-ui)" }}>{s.feedback.summary}</p>}
              </div>
            </div>
          )) : <p className="muted">No sessions yet.</p>}
        </div>
      </div>

      <div className="card">
        <h2 className="card__title">Badges</h2>
        <div className="grid grid--4">
          {p.badges.map((b) => (
            <div key={b.id} className={`badge ${b.earned ? "" : "badge--locked"}`}>
              <span className="badge__icon"><BadgeIcon name={b.icon} /></span>
              <span className="badge__title">{b.title}</span>
              <span className="muted" style={{ fontSize: 12 }}>{b.earned ? `Earned ${new Date(b.earned_at!).toLocaleDateString()}` : b.description}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
