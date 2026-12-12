import { Bot, Users, Heart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/Button";
import { OnboardingShell } from "../components/OnboardingShell";
import { Pill } from "../components/Pill";
import { useAuth } from "../app/AuthContext";

const LEVELS = [
  { n: 1, icon: Bot, title: "Practice", text: "Talk with Sage, rehearse interviews and presentations with AI, with an optional calm coach.", xp: 0 },
  { n: 2, icon: Users, title: "Connect", text: "Get matched with people at the same stage who share your interests. Chat 1:1 at your pace.", xp: 300 },
  { n: 3, icon: Heart, title: "Community", text: "Join events, themed discussions and group challenges.", xp: 800 },
];

/** Shown to a patient on first sign-in: where their doctor placed them on the journey. */
export default function Journey() {
  const { user } = useAuth();
  const nav = useNavigate();
  if (!user) return null;
  const start = () => { localStorage.setItem(`journey_seen_${user.id}`, "1"); nav("/app"); };
  return (
    <OnboardingShell current={2} steps={["Account", "Your journey"]}>
      <main className="ob__content">
        <div className="ob__head">
          <p className="ob__eyebrow">WELCOME, {user.display_name.toUpperCase()}</p>
          <h1 className="ob__title">Your doctor placed you at Level {user.level}.</h1>
          <p className="ob__lead">AI prepares you. Humans connect you. Communities welcome you. Daily challenges earn XP and badges along the way, and your doctor can adjust your level at each follow-up.</p>
        </div>
        <div className="options">
          {LEVELS.map((l) => {
            const current = l.n === user.level;
            const open = l.n <= user.level;
            return (
              <div key={l.n} className={`option ${current ? "option--selected" : ""}`} style={{ width: 300, cursor: "default", opacity: open ? 1 : 0.7 }}>
                <span className="option__top"><span className="option__icon"><l.icon size={22} color={current ? "#fff" : "#1f2024"} /></span></span>
                <span className="option__title">Level {l.n} · {l.title}</span>
                <span className="option__text">{l.text}</span>
                <Pill>{current ? "You start here" : open ? "Included" : `Unlocks at ${l.xp} XP or with your doctor`}</Pill>
              </div>
            );
          })}
        </div>
        <Button onClick={start}>Start my journey</Button>
      </main>
    </OnboardingShell>
  );
}
