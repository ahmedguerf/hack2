import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { Logo } from "../components/Logo";
import { Pill } from "../components/Pill";
import "../styles/welcome.css";

const FEATURES = [
  { icon: "mic", title: "Practice with AI", sub: "Privately, first" },
  { icon: "users", title: "Connect with people", sub: "When you're ready" },
  { icon: "heart", title: "Join communities", sub: "No pressure, ever" },
] as const;

type Props = { onSignIn?: () => void; onDoctor?: () => void };

export default function Welcome({ onSignIn, onDoctor }: Props) {
  return (
    <div className="welcome">
      <header className="welcome__nav">
        <Logo />
        <div className="welcome__nav-spacer" />
        <div className="welcome__help">
          <Icon name="help" size={16} />
          <span>Healthcare professional?</span>
        </div>
        <Button variant="secondary" onClick={onDoctor}>Doctor space</Button>
      </header>

      <main className="welcome__content">
        <section className="welcome__copy">
          <Pill>
            <Icon name="shield" size={14} />
            Private · Pseudonymous · At your own pace
          </Pill>

          <h1 className="welcome__title">
            Your journey<br />starts here.
          </h1>

          <p className="welcome__lead">
            A safe space to practice, connect and grow at your own pace. AI prepares you.
            Humans connect you. Communities welcome you.
          </p>

          <p className="welcome__lead" style={{ fontSize: 14 }}>
            Your account is set up by your doctor, who gives you your email and password.
          </p>

          <div className="welcome__actions">
            <Button onClick={onSignIn}>Sign in</Button>
            <Button variant="secondary" onClick={onDoctor}>I'm a doctor</Button>
          </div>

          <ul className="welcome__features" style={{ listStyle: "none", margin: 0, padding: "16px 0 0" }}>
            {FEATURES.map((f) => (
              <li className="feature" key={f.title}>
                <div className="feature__tile"><Icon name={f.icon} size={18} /></div>
                <div>
                  <p className="feature__title">{f.title}</p>
                  <p className="feature__sub">{f.sub}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <aside className="hero" aria-hidden="true">
          <img className="hero__ellipse" src="/assets/hero-ellipse.svg" alt="" />
          <img className="hero__illustration" src="/assets/illustration-connection.svg" alt="" />
          <div className="hero__levels">
            <Pill tone="ink">{"1  Practice"}</Pill>
            <Pill tone="soft">{"2  Connect"}</Pill>
            <Pill tone="soft">{"3  Community"}</Pill>
          </div>
        </aside>
      </main>
    </div>
  );
}
