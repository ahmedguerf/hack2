import { useState } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { OnboardingShell } from "../components/OnboardingShell";
import { Pill } from "../components/Pill";

type Choice = "yes" | "no";
type Props = { onBack?: () => void; onContinue?: (choice: Choice) => void };

const OPTIONS: { id: Choice; icon: "stethoscope" | "compass"; title: string; text: string; next: string }[] = [
  { id: "yes", icon: "stethoscope", title: "Yes, I have a diagnosis confirmed by a doctor.", text: "We'll prepare your experience. Sharing any proof is optional and stays private.", next: "Next: confirmation" },
  { id: "no", icon: "compass", title: "No, I have not received a diagnosis.", text: "A short AI-guided orientation will help us understand which experience may suit you.", next: "Next: 8 short questions" },
];

export default function DiagnosisQuestion({ onBack, onContinue }: Props) {
  const [choice, setChoice] = useState<Choice>("yes");

  return (
    <OnboardingShell current={1}>
      <main className="ob__content">
        <div className="ob__head">
          <p className="ob__eyebrow">ORIENTATION · STEP 1</p>
          <h1 className="ob__title">Have you been diagnosed with social anxiety by a healthcare professional?</h1>
          <p className="ob__lead">This helps us shape your experience. Your answer is private and is never shown on your public profile.</p>
        </div>

        <div className="options" role="radiogroup">
          {OPTIONS.map((o) => {
            const selected = choice === o.id;
            return (
              <button key={o.id} type="button" role="radio" aria-checked={selected}
                className={`option ${selected ? "option--selected" : ""}`} onClick={() => setChoice(o.id)}>
                <span className="option__top">
                  <span className="option__icon"><Icon name={o.icon} size={22} /></span>
                  <span className="option__spacer" />
                  <span className="option__radio">{selected && <Icon name="check" size={14} />}</span>
                </span>
                <span className="option__title">{o.title}</span>
                <span className="option__text">{o.text}</span>
                <Pill>{o.next}</Pill>
              </button>
            );
          })}
        </div>

        <div className="ob__actions">
          <Button variant="ghost" onClick={onBack}>Back</Button>
          <Button onClick={() => onContinue?.(choice)}>Continue</Button>
        </div>

        <p className="ob__note">
          <Icon name="lock" size={14} />
          Health information is encrypted, never used for matching, and you can delete it anytime.
        </p>
      </main>
    </OnboardingShell>
  );
}
