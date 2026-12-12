import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import "../styles/onboarding.css";

const DEFAULT_STEPS = ["Orientation", "Questionnaire", "Identity", "Your journey"];

/** current: 1-based index of the active step. Steps before it are shown as done. */
export function OnboardingShell({ current, children, steps = DEFAULT_STEPS, aside }: { current: number; children: ReactNode; steps?: string[]; aside?: ReactNode }) {
  return (
    <div className="ob">
      <header className="ob__nav">
        <Logo />
        <ol className="stepper" aria-label="Progress">
          {steps.map((label, i) => {
            const n = i + 1;
            const state = n < current ? "done" : n === current ? "active" : "todo";
            return (
              <li key={label} className="stepper__item">
                {i > 0 && <span className={`stepper__line ${n <= current ? "stepper__line--on" : ""}`} />}
                <span className={`step step--${state}`} aria-current={state === "active" ? "step" : undefined}>
                  <span className="step__dot">
                    {state === "done" ? <Icon name="check" size={14} /> : n}
                  </span>
                  <span className="step__label">{label}</span>
                </span>
              </li>
            );
          })}
        </ol>
        {aside ?? (
          <div className="ob__help">
            <Icon name="help" size={16} />
            <span>Need help?</span>
          </div>
        )}
      </header>
      {children}
    </div>
  );
}
