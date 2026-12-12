import { useState } from "react";
import { Button } from "../components/Button";
import { Icon, type IconName } from "../components/Icon";
import { OnboardingShell } from "../components/OnboardingShell";
import { Pill } from "../components/Pill";

type Choice = "skip" | "clinician" | "document";
type Props = { onContinue?: (choice: Choice) => void };

const ROWS: { id: Choice; title: string; sub: string; icon: IconName }[] = [
  { id: "skip", title: "Skip for now", sub: "You can add this later from Privacy settings.", icon: "check-ink" },
  { id: "clinician", title: "Ask my clinician to confirm by email", sub: "They only confirm — they don't see your activity.", icon: "mail" },
  { id: "document", title: "Add a document later", sub: "Stored encrypted, deletable anytime.", icon: "file" },
];

export default function YesPathway({ onContinue }: Props) {
  const [choice, setChoice] = useState<Choice>("skip");

  return (
    <OnboardingShell current={2}>
      <main className="ob__content" style={{ gap: 24 }}>
        <img src="/assets/illustration-connection-sm.svg" width={260} height={216.667} alt="" />

        <div className="ob__head" style={{ gap: 10, width: "auto" }}>
          <h1 className="ob__title">Thank you for sharing this with us.</h1>
          <p className="ob__sub">Let's prepare your personal experience.</p>
        </div>

        <section className="confirm" role="radiogroup" aria-label="Professional confirmation">
          <div className="confirm__head">
            <h2 className="confirm__title">Professional confirmation</h2>
            <Pill tone="mist">Optional</Pill>
          </div>
          <p className="option__text">
            Depending on our verification policy, you may confirm your diagnosis. You never have to upload
            medical documents to use RECONNECT AI.
          </p>
          {ROWS.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={choice === r.id}
              className={`radio-row ${choice === r.id ? "radio-row--on" : ""}`} onClick={() => setChoice(r.id)}>
              <span className="radio-row__dot" />
              <span className="radio-row__text">
                <span className="radio-row__title">{r.title}</span>
                <span className="radio-row__sub">{r.sub}</span>
              </span>
              {(r.id !== "skip" || choice === "skip") && <Icon name={r.icon} size={18} />}
            </button>
          ))}
        </section>

        <Button onClick={() => onContinue?.(choice)}>Continue</Button>
      </main>
    </OnboardingShell>
  );
}
