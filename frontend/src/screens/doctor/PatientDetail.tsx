import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, KeyRound, Save } from "lucide-react";
import { api } from "../../lib/api";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import { InsightsCard } from "../../components/InsightsCard";
import { ComposureTrend, composureLabel, type ComposurePoint } from "../../components/ComposureTrend";
import { ProofImage } from "../../components/ProofUpload";
import { ASSESSMENT_AREAS, LEVEL_INFO, SCALE, generatePassword } from "../../lib/profile";

type Detail = {
  patient: { id: string; display_name: string; email: string; level: 1 | 2 | 3; assigned_level: 1 | 2 | 3; xp: number; streak: number; interests: string[]; language: string; last_active_date: string | null; created_at: string; city?: string | null; country?: string | null;
    onboarding: { diagnosed?: string; notes?: string; assessment?: Record<string, string | null>; assessed_at?: string } };
  unlockedLevel: number;
  stats: { challengesCompleted: number; badges: number; simulations: number };
  recentSessions: { id: string; scenario: string; kind: string; feedback: { summary?: string; clarity?: number; structure?: number; relevance?: number; composure?: { posture: number | null; voice: number | null } } | null; created_at: string }[];
  composureTrend: ComposurePoint[];
  proofs: { id: string; challenge_id: string; challenge_title: string; date: string; note: string | null; status: "submitted" | "rejected"; review_note: string | null; created_at: string }[];
};


export default function PatientDetail() {
  const { id = "" } = useParams();
  const { toast } = useToasts();
  const [d, setD] = useState<Detail | null>(null);
  const [level, setLevel] = useState<1 | 2 | 3>(1);
  const [notes, setNotes] = useState("");
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [place, setPlace] = useState({ city: "", country: "" });

  const load = () => api<Detail>(`/doctor/patients/${id}`).then((r) => { setD(r); setLevel(r.patient.level); setNotes(r.patient.onboarding.notes ?? ""); setPlace({ city: r.patient.city ?? "", country: r.patient.country ?? "" }); });
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <p className="muted">Loading…</p>;
  const p = d.patient;

  const patch = async (body: Record<string, unknown>, msg: string) => {
    try { await api(`/doctor/patients/${id}`, { method: "PATCH", body }); toast(msg); load(); } catch (e) { toast((e as Error).message); }
  };
  const rejectProof = async (proofId: string) => {
    const note = window.prompt("Reason for rejecting this proof (optional)") ;
    if (note === null) return;
    try { await api(`/doctor/proofs/${proofId}`, { method: "PATCH", body: { status: "rejected", note } }); toast("Proof rejected, XP removed"); load(); }
    catch (e) { toast((e as Error).message); }
  };
  const resetPassword = async () => {
    const pw = generatePassword();
    await patch({ password: pw }, "Password reset");
    setNewPassword(pw);
  };

  return (
    <>
      <div className="page-head">
        <Link to="/doctor" className="icon-btn" aria-label="Back"><ArrowLeft size={18} /></Link>
        <div className="page-head__text">
          <p className="eyebrow">Patient · since {new Date(p.created_at).toLocaleDateString()}</p>
          <h1 className="page-title">{p.display_name}</h1>
          <p className="page-sub">{p.email} · last active {p.last_active_date ?? "never"}</p>
        </div>
        <Pill tone="ink">Level {p.level} · {LEVEL_INFO[p.level].name}</Pill>
      </div>

      <div className="grid grid--4">
        <div className="card"><p className="muted">XP</p><p className="stat">{p.xp}</p></div>
        <div className="card"><p className="muted">Streak</p><p className="stat">{p.streak} d</p></div>
        <div className="card"><p className="muted">Simulations</p><p className="stat">{d.stats.simulations}</p></div>
        <div className="card"><p className="muted">Challenges · badges</p><p className="stat">{d.stats.challengesCompleted} · {d.stats.badges}</p></div>
      </div>

      <InsightsCard path={`/doctor/patients/${p.id}/insights`} title="AI activity summary" />

      <div className="grid grid--2">
        <div className="card">
          <h2 className="card__title">Level</h2>
          <p className="muted">The patient can use everything up to the level you set (or higher levels they unlock with XP — currently up to Level {d.unlockedLevel}).</p>
          <div className="row row--wrap">
            {([1, 2, 3] as const).map((n) => <button key={n} className={`chip ${level === n ? "chip--on" : ""}`} onClick={() => setLevel(n)}>Level {n} · {LEVEL_INFO[n].name}</button>)}
          </div>
          <p className="muted">{LEVEL_INFO[level].text}</p>
          <Button disabled={level === p.level && level === p.assigned_level} onClick={() => patch({ level }, `Moved to Level ${level}`)}><Save size={16} /> Save level</Button>
          <h2 className="card__title" style={{ marginTop: 8 }}>Location <span className="muted" style={{ fontWeight: 400 }}>(outing suggestions)</span></h2>
          <div className="row">
            <input className="input" placeholder="City" value={place.city} onChange={(e) => setPlace({ ...place, city: e.target.value })} />
            <input className="input" style={{ maxWidth: 90 }} placeholder="TN" maxLength={2} value={place.country} onChange={(e) => setPlace({ ...place, country: e.target.value.toUpperCase() })} />
            <Button variant="secondary" disabled={place.city === (p.city ?? "") && place.country === (p.country ?? "")} onClick={() => patch(place, "Location saved")}><Save size={16} /></Button>
          </div>
        </div>

        <div className="card">
          <h2 className="card__title">Clinical notes <Pill tone="mist">Private</Pill></h2>
          <p className="muted">Diagnosis: <b>{p.onboarding.diagnosed === "yes" ? "social anxiety diagnosed" : p.onboarding.diagnosed === "no" ? "no formal diagnosis" : "not specified"}</b>{p.onboarding.assessed_at && ` · updated ${new Date(p.onboarding.assessed_at).toLocaleDateString()}`}</p>
          <textarea className="textarea" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button variant="secondary" disabled={notes === (p.onboarding.notes ?? "")} onClick={() => patch({ clinical: { notes } }, "Notes saved")}><Save size={16} /> Save notes</Button>
        </div>
      </div>

      <div className="grid grid--2">
        <div className="card">
          <h2 className="card__title">Initial assessment</h2>
          {ASSESSMENT_AREAS.map((a) => {
            const v = p.onboarding.assessment?.[a];
            return <div key={a} className="row row--between"><span className="muted">{a}</span><b>{SCALE.find((s) => s.id === v)?.label ?? "—"}</b></div>;
          })}
        </div>
        <div className="card">
          <h2 className="card__title">Posture & voice during simulations</h2>
          <p className="muted">0-100 per session, higher is better. Posture: shoulders, open hands, face visible. Voice: pace, repeated words, tone.</p>
          <ComposureTrend data={d.composureTrend} empty="No simulation measured yet." />
          <h2 className="card__title" style={{ marginTop: 8 }}>Recent sessions</h2>
          {d.recentSessions.length ? d.recentSessions.map((s) => (
            <div key={s.id} className="row" style={{ alignItems: "flex-start" }}>
              <Pill tone="mist">{s.scenario}</Pill>
              <p className="muted" style={{ flex: 1 }}>
                {new Date(s.created_at).toLocaleDateString()}
                {s.feedback?.clarity != null && ` · clarity ${s.feedback.clarity}, structure ${s.feedback.structure}, relevance ${s.feedback.relevance}`}
                {composureLabel(s.feedback) && ` · ${composureLabel(s.feedback)}`}
              </p>
            </div>
          )) : <p className="muted">No sessions yet.</p>}
        </div>
      </div>

      <div className="card">
        <h2 className="card__title">Challenge proofs</h2>
        <p className="muted">Photos sent by the patient to validate their challenges. Reject a proof if it doesn't show the challenge: the XP is removed.</p>
        {d.proofs.length ? (
          <div className="proof-grid">
            {d.proofs.map((x) => (
              <div key={x.id} className={`proof-card ${x.status === "rejected" ? "proof-card--rejected" : ""}`}>
                <ProofImage id={x.id} />
                <b style={{ fontSize: 13 }}>{x.challenge_title}</b>
                <span className="muted" style={{ fontSize: 12 }}>{new Date(x.created_at).toLocaleString()}</span>
                {x.note && <span style={{ fontSize: 13 }}>“{x.note}”</span>}
                {x.status === "rejected"
                  ? <Pill tone="mist">Rejected{x.review_note ? `: ${x.review_note}` : ""}</Pill>
                  : <Button variant="secondary" className="btn--sm" onClick={() => rejectProof(x.id)}>Reject</Button>}
              </div>
            ))}
          </div>
        ) : <p className="muted">No proof sent yet.</p>}
      </div>

      <div className="card">
        <h2 className="card__title">Access</h2>
        <div className="row">
          <Button variant="secondary" onClick={resetPassword}><KeyRound size={16} /> Reset password</Button>
          {newPassword && <p>New password: <b style={{ fontFamily: "monospace", fontSize: 16 }}>{newPassword}</b> <span className="muted">— give it to the patient; it won't be shown again.</span></p>}
        </div>
      </div>
    </>
  );
}
