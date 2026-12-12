import { useState } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { OnboardingShell } from "../components/OnboardingShell";
import { Pill } from "../components/Pill";

const CATEGORIES = [
  "Speaking in front of others",
  "Starting conversations",
  "Group discussions",
  "Meeting new people",
  "Job interviews",
  "Expressing opinions",
  "Social events",
  "Academic & work activities",
];

const SCALE = [
  { id: "never", label: "Never" },
  { id: "rarely", label: "Rarely" },
  { id: "sometimes", label: "Sometimes" },
  { id: "often", label: "Often" },
  { id: "almost-always", label: "Almost always" },
] as const;

type Props = {
  /** 1-based question number (the Figma design shows question 3 of 8) */
  step?: number;
  question?: string;
  onBack?: () => void;
  onNext?: (answer: string | null) => void;
  /** Sage's hint for this question */
  guide?: string;
};

export default function Questionnaire({
  step = 3,
  question = "When you're expected to speak during a group discussion, how often do you feel uncomfortable or hold back?",
  onBack,
  onNext,
  guide = "Take your time. Pick whatever feels closest — there are no right or wrong answers.",
}: Props) {
  const [answer, setAnswer] = useState<string | null>(null);
  const total = CATEGORIES.length;

  return (
    <OnboardingShell current={2}>
      <main className="q">
        <section className="q__card">
          <div className="q__top">
            <div className="q__top-text">
              <p className="ob__eyebrow">QUESTION {step} OF {total} · {CATEGORIES[step - 1].toUpperCase()}</p>
              <p className="option__text">Let's understand your social interaction experience.</p>
            </div>
            <Pill tone="mist">About 3 min left</Pill>
          </div>

          <div className="q__progress" aria-hidden="true">
            {CATEGORIES.map((c, i) => (
              <span key={c} className={`q__seg ${i < step - 1 ? "q__seg--done" : i === step - 1 ? "q__seg--now" : ""}`} />
            ))}
          </div>

          <div className="q__cats">
            {CATEGORIES.map((c, i) =>
              i < step - 1 ? <Pill key={c} tone="soft">✓ {c}</Pill>
              : i === step - 1 ? <Pill key={c} tone="ink">{c}</Pill>
              : <Pill key={c} tone="sky">{c}</Pill>
            )}
          </div>

          <h1 className="q__title">{question}</h1>

          <div className="q__scale" role="radiogroup">
            {SCALE.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={answer === s.id}
                className={`scale ${answer === s.id ? "scale--on" : ""}`} onClick={() => setAnswer(s.id)}>
                <img src={`/assets/scale-${s.id}.svg`} alt="" />
                {s.label}
              </button>
            ))}
          </div>

          <div className="q__hint">
            <Icon name="info" size={16} />
            <p style={{ flex: 1 }}>Think about the last few months — in class, at work, or with friends. There are no right or wrong answers.</p>
          </div>

          <div className="q__footer">
            <Button variant="secondary" onClick={onBack}>Back</Button>
            <span className="q__footer-spacer" />
            <Button variant="ghost" onClick={() => onNext?.(null)}>Prefer not to say</Button>
            <Button disabled={!answer} onClick={() => onNext?.(answer)}>Continue</Button>
          </div>
        </section>

        <aside className="q__side">
          <div className="panel">
            <div className="guide">
              <span className="guide__avatar"><Icon name="sparkle" size={20} /></span>
              <div>
                <p className="guide__name">Sage · your AI guide</p>
                <p className="guide__tag">Here to explain, never to judge</p>
              </div>
            </div>
            <p className="guide__bubble">
              {guide}
            </p>
            <Button variant="soft">Explain this question</Button>
          </div>

          <div className="panel panel--soft">
            <p className="panel__title">Why we ask</p>
            <p className="panel__text">Your answers help us suggest a pathway. Questions are based on professionally reviewed screening criteria.</p>
          </div>

          <div className="panel panel--outline">
            <p className="panel__title"><Icon name="shield-ink" size={16} />Not a diagnosis</p>
            <p className="panel__text">This orientation does not diagnose anything. Only a healthcare professional can do that.</p>
          </div>
        </aside>
      </main>
    </OnboardingShell>
  );
}
