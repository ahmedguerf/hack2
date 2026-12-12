import { useState } from "react";
import { Link } from "react-router-dom";
import { Copy, RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { OnboardingShell } from "../../components/OnboardingShell";
import { Pill } from "../../components/Pill";
import { useToasts } from "../../app/Toasts";
import { ASSESSMENT_AREAS, AVAILABILITY, INTERESTS, LANGUAGES, LEVEL_INFO, PREFS, SCALE, generatePassword, suggestLevel } from "../../lib/profile";

const STEPS = ["Patient", "Diagnosis", "Assessment", "Level & access"];

const DIAGNOSIS = [
  { id: "yes" as const, icon: "stethoscope" as const, title: "Yes, social anxiety is diagnosed.", text: "Diagnosis confirmed during examination or by a previous specialist." },
  { id: "no" as const, icon: "compass" as const, title: "No formal diagnosis.", text: "Social discomfort or isolation without a confirmed diagnosis." },
];

/** Doctor-led onboarding: replaces the patient self-onboarding (diagnosis question + questionnaire). */
export default function NewPatient() {
  const { toast } = useToasts();
  const [step, setStep] = useState(1);
  const [p, setP] = useState({ display_name: "", email: "", language: "en", availability: "evenings", city: "", country: "" });
  const [interests, setInterests] = useState<string[]>([]);
  const [prefs, setPrefs] = useState<string[]>(["text"]);
  const [diagnosed, setDiagnosed] = useState<"yes" | "no" | null>(null);
  const [notes, setNotes] = useState("");
  const [assessment, setAssessment] = useState<Record<string, string | null>>({});
  const [level, setLevel] = useState<1 | 2 | 3 | null>(null);
  const [password, setPassword] = useState(generatePassword);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; display_name: string; email: string; level: number } | null>(null);
  const toggle = (list: string[], set: (x: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const suggested = suggestLevel(assessment);

  const create = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api<{ patient: { id: string; display_name: string; email: string; level: number } }>("/doctor/patients", {
        body: { ...p, interests, comm_prefs: prefs, level: level ?? suggested, password, clinical: { diagnosed, notes, assessment } },
      });
      setCreated(r.patient);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast("Copied"));

  if (created) {
    const creds = `RECONNECT AI\nEmail: ${created.email}\nPassword: ${password}\nSign in at: ${location.origin}/login`;
    return (
      <OnboardingShell current={5} steps={STEPS}>
        <main className="ob__content">
          <div className="ob__head">
            <p className="ob__eyebrow">ACCOUNT CREATED</p>
            <h1 className="ob__title">{created.display_name} is ready to start at Level {created.level}.</h1>
            <p className="ob__lead">Give these credentials to your patient. The password is shown only once — you can reset it later from the patient's page.</p>
          </div>
          <section className="confirm">
            <div className="row row--between"><span className="muted">Email</span><b>{created.email}</b></div>
            <div className="row row--between"><span className="muted">Password</span><b style={{ fontFamily: "monospace", fontSize: 16 }}>{password}</b></div>
            <Button variant="soft" onClick={() => copy(creds)}><Copy size={16} /> Copy credentials</Button>
          </section>
          <div className="ob__actions">
            <Link className="btn btn--secondary" to={`/doctor/patients/${created.id}`}>Open patient</Link>
            <Button onClick={() => location.reload()}>Create another patient</Button>
          </div>
        </main>
      </OnboardingShell>
    );
  }

  const canNext = step === 1 ? p.display_name.trim() && /^\S+@\S+\.\S+$/.test(p.email) : step === 2 ? !!diagnosed : true;
  const back = <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 1}>Back</Button>;
  const next = <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Continue</Button>;

  return (
    <OnboardingShell current={step} steps={STEPS} aside={<Link to="/doctor" className="ob__help">Cancel</Link>}>
      {step === 1 && (
        <main className="ob__content">
          <div className="ob__head">
            <p className="ob__eyebrow">PATIENT · STEP 1</p>
            <h1 className="ob__title">Who is the patient?</h1>
            <p className="ob__lead">The display name is what other users see — a first name or pseudonym. Interests and preferences are used for matching; clinical information never is.</p>
          </div>
          <section className="card profile-card">
            <div className="grid grid--2">
              <label className="label">Display name (first name or pseudonym)
                <input className="input" autoComplete="off" maxLength={40} value={p.display_name} onChange={(e) => setP({ ...p, display_name: e.target.value })} />
              </label>
              <label className="label">Patient's email (used to sign in)
                <input className="input" type="email" autoComplete="off" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} />
              </label>
              <label className="label">Language
                <select className="select" value={p.language} onChange={(e) => setP({ ...p, language: e.target.value })}>
                  {LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label className="label">City (for outing suggestions)
                <input className="input" autoComplete="off" maxLength={80} value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })} placeholder="e.g. Tunis, Paris, Casablanca" />
              </label>
              <label className="label">Country code
                <input className="input" autoComplete="off" maxLength={2} value={p.country} onChange={(e) => setP({ ...p, country: e.target.value.toUpperCase() })} placeholder="e.g. TN, FR, MA" />
              </label>
              <label className="label">Usually available
                <select className="select" value={p.availability} onChange={(e) => setP({ ...p, availability: e.target.value })}>
                  {AVAILABILITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            </div>
            <div className="stack">
              <span className="label">Interests</span>
              <div className="row row--wrap">{INTERESTS.map((i) => <button type="button" key={i} className={`chip ${interests.includes(i) ? "chip--on" : ""}`} onClick={() => toggle(interests, setInterests, i)}>{i}</button>)}</div>
            </div>
            <div className="stack">
              <span className="label">Most comfortable with</span>
              <div className="row row--wrap">{PREFS.map((x) => <button type="button" key={x.id} className={`chip ${prefs.includes(x.id) ? "chip--on" : ""}`} onClick={() => toggle(prefs, setPrefs, x.id)}>{x.label}</button>)}</div>
            </div>
          </section>
          <div className="ob__actions">{back}{next}</div>
        </main>
      )}

      {step === 2 && (
        <main className="ob__content">
          <div className="ob__head">
            <p className="ob__eyebrow">DIAGNOSIS · STEP 2</p>
            <h1 className="ob__title">Has the patient been diagnosed with social anxiety?</h1>
            <p className="ob__lead">Visible only to you. Never shown to the patient's contacts and never used for matching.</p>
          </div>
          <div className="options" role="radiogroup">
            {DIAGNOSIS.map((o) => {
              const selected = diagnosed === o.id;
              return (
                <button key={o.id} type="button" role="radio" aria-checked={selected} className={`option ${selected ? "option--selected" : ""}`} onClick={() => setDiagnosed(o.id)}>
                  <span className="option__top">
                    <span className="option__icon"><Icon name={o.icon} size={22} /></span>
                    <span className="option__spacer" />
                    <span className="option__radio">{selected && <Icon name="check" size={14} />}</span>
                  </span>
                  <span className="option__title">{o.title}</span>
                  <span className="option__text">{o.text}</span>
                </button>
              );
            })}
          </div>
          <label className="label" style={{ width: 760, maxWidth: "100%" }}>Clinical notes (private)
            <textarea className="textarea" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Context, goals agreed with the patient, follow-up plan…" />
          </label>
          <div className="ob__actions">{back}{next}</div>
          <p className="ob__note"><Icon name="lock" size={14} />Clinical information is only visible in your doctor space.</p>
        </main>
      )}

      {step === 3 && (
        <main className="ob__content">
          <div className="ob__head">
            <p className="ob__eyebrow">ASSESSMENT · STEP 3</p>
            <h1 className="ob__title">How often does the patient feel uncomfortable or avoid…</h1>
            <p className="ob__lead">Based on your examination. Unanswered areas are fine.</p>
          </div>
          <section className="card" style={{ width: 960, maxWidth: "100%", gap: 4 }}>
            {ASSESSMENT_AREAS.map((area) => (
              <div key={area} className="row" style={{ padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <span style={{ width: 230, font: "600 14px/20px var(--font-ui)" }}>{area}</span>
                <div className="row row--wrap" style={{ flex: 1, gap: 6 }}>
                  {SCALE.map((s) => (
                    <button key={s.id} type="button" className={`chip ${assessment[area] === s.id ? "chip--on" : ""}`}
                      onClick={() => setAssessment({ ...assessment, [area]: assessment[area] === s.id ? null : s.id })}>{s.label}</button>
                  ))}
                </div>
              </div>
            ))}
          </section>
          <div className="ob__actions">{back}{next}</div>
        </main>
      )}

      {step === 4 && (
        <main className="ob__content">
          <div className="ob__head">
            <p className="ob__eyebrow">LEVEL & ACCESS · STEP 4</p>
            <h1 className="ob__title">Where should {p.display_name || "the patient"} start?</h1>
            <p className="ob__lead">Suggested from the assessment: <b>Level {suggested}</b>. You decide — and you can change it at any follow-up.</p>
          </div>
          <div className="options" role="radiogroup">
            {([1, 2, 3] as const).map((n) => {
              const selected = (level ?? suggested) === n;
              return (
                <button key={n} type="button" role="radio" aria-checked={selected} className={`option ${selected ? "option--selected" : ""}`} style={{ width: 300 }} onClick={() => setLevel(n)}>
                  <span className="option__top">
                    <Pill tone={selected ? "ink" : "soft"}>Level {n}</Pill>
                    <span className="option__spacer" />
                    <span className="option__radio">{selected && <Icon name="check" size={14} />}</span>
                  </span>
                  <span className="option__title">{LEVEL_INFO[n].name}</span>
                  <span className="option__text">{LEVEL_INFO[n].text}</span>
                  {n === suggested && <Pill>Suggested</Pill>}
                </button>
              );
            })}
          </div>
          <section className="confirm">
            <div className="confirm__head"><h2 className="confirm__title">Sign-in details for the patient</h2></div>
            <div className="row row--between"><span className="muted">Email</span><b>{p.email}</b></div>
            <label className="label">Temporary password
              <div className="row">
                <input className="input" autoComplete="new-password" style={{ fontFamily: "monospace" }} value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="icon-btn" onClick={() => setPassword(generatePassword())} title="Generate another"><RefreshCw size={16} /></button>
              </div>
            </label>
          </section>
          {error && <p className="error">{error}</p>}
          <div className="ob__actions">{back}<Button onClick={create} disabled={busy || password.length < 8}>{busy ? "Creating…" : "Create patient account"}</Button></div>
        </main>
      )}
    </OnboardingShell>
  );
}
