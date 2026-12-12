import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/Button";
import { Logo } from "../components/Logo";
import { useAuth } from "../app/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const u = await login(email, password);
      if (u.role === "doctor") nav("/doctor");
      else nav(!u.last_active_date && !localStorage.getItem(`journey_seen_${u.id}`) ? "/journey" : "/app");
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <form className="card auth__card" onSubmit={submit}>
        <Logo />
        <h1 className="page-title">Welcome</h1>
        <p className="muted">Sign in with the email and password your doctor gave you.</p>
        <label className="label">Email<input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="label">Password<input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        <p className="muted">No account yet? Your doctor creates it for you after your appointment.</p>
        <p className="muted">Healthcare professional? <Link to="/doctor/register">Create a doctor account</Link></p>
      </form>
    </div>
  );
}
