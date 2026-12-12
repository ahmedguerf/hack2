import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../../components/Button";
import { Logo } from "../../components/Logo";
import { useAuth } from "../../app/AuthContext";

export default function DoctorRegister() {
  const { registerDoctor } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ display_name: "", email: "", password: "", invite_code: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await registerDoctor(f); nav("/doctor"); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <form className="card auth__card" onSubmit={submit}>
        <Logo />
        <h1 className="page-title">Doctor account</h1>
        <p className="muted">Create patient accounts after examination, set their level and follow their progress.</p>
        <label className="label">Full name<input className="input" autoComplete="name" required value={f.display_name} onChange={set("display_name")} placeholder="Dr. …" /></label>
        <label className="label">Professional email<input className="input" type="email" autoComplete="username" required value={f.email} onChange={set("email")} /></label>
        <label className="label">Password<input className="input" type="password" autoComplete="new-password" required minLength={8} value={f.password} onChange={set("password")} /></label>
        <label className="label">Professional invite code<input className="input" autoComplete="off" required value={f.invite_code} onChange={set("invite_code")} /></label>
        {error && <p className="error">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create doctor account"}</Button>
        <p className="muted">Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
