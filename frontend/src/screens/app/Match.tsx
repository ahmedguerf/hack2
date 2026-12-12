import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Lock, MessageCircle, UserPlus, X } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import type { ProgressDelta, PublicUser } from "../../lib/types";

type Suggestion = { user: PublicUser; score: number; shared: string[]; why: string };
type MatchRow = { id: string; status: string; incoming: boolean; other: PublicUser; shared: string[]; canChat: boolean };

export default function Match() {
  const { user } = useAuth();
  const { toast, progress } = useToasts();
  const [sugg, setSugg] = useState<Suggestion[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const locked = (user?.level ?? 1) < 2;

  const load = () => {
    if (locked) return;
    api<{ suggestions: Suggestion[] }>("/match/suggestions").then((r) => setSugg(r.suggestions)).catch((e) => toast(e.message));
    api<{ matches: MatchRow[] }>("/match").then((r) => setMatches(r.matches));
  };
  useEffect(load, [locked, user?.level]); // eslint-disable-line react-hooks/exhaustive-deps

  if (locked) {
    return (
      <div className="card" style={{ alignItems: "center", textAlign: "center", padding: 48 }}>
        <span className="tile tile--ink"><Lock size={20} /></span>
        <h1 className="page-title">Connect opens at Level 2</h1>
        <p className="page-sub" style={{ maxWidth: 520 }}>Matching connects you with people at the <b>same level</b> who share your interests. Keep practising with Sage and the simulations — once you reach 300 XP you can move to Level 2 whenever you feel ready.</p>
        <Link className="btn btn--primary" to="/app/challenges">See today's challenges</Link>
      </div>
    );
  }

  const request = async (id: string) => {
    try { const r = await api<{ progress: ProgressDelta }>("/match/request", { body: { userId: id } }); progress(r.progress); toast("Request sent. They'll see it next time they connect."); load(); }
    catch (e) { toast((e as Error).message); }
  };
  const respond = async (id: string, accept: boolean) => {
    try { const r = await api<{ progress?: ProgressDelta }>(`/match/${id}/respond`, { body: { accept } }); progress(r.progress); load(); }
    catch (e) { toast((e as Error).message); }
  };

  const incoming = matches.filter((m) => m.status === "pending" && m.incoming);
  const outgoing = matches.filter((m) => m.status === "pending" && !m.incoming);
  const accepted = matches.filter((m) => m.status === "accepted");

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Level {user?.level} · Human connection</p>
          <h1 className="page-title">Connect</h1>
          <p className="page-sub">Suggestions are people at your level, matched on shared interests, language, availability and how you like to communicate — never on health information.</p>
        </div>
      </div>

      {incoming.length > 0 && (
        <div className="card card--soft">
          <h2 className="card__title">Requests for you</h2>
          {incoming.map((m) => (
            <div key={m.id} className="row">
              <span className="avatar">{m.other.display_name[0]}</span>
              <div style={{ flex: 1 }}><b>{m.other.display_name}</b><p className="muted">{m.shared.length ? `Shared: ${m.shared.join(", ")}` : "Same level as you"}</p></div>
              <Button className="btn--sm" onClick={() => respond(m.id, true)}><Check size={14} /> Accept</Button>
              <Button variant="ghost" className="btn--sm" onClick={() => respond(m.id, false)}><X size={14} /> Not now</Button>
            </div>
          ))}
        </div>
      )}

      {accepted.length > 0 && (
        <div className="card">
          <h2 className="card__title">Your connections</h2>
          <div className="grid grid--3">
            {accepted.map((m) => (
              <div key={m.id} className="card card--flat">
                <div className="row"><span className="avatar">{m.other.display_name[0]}</span><b>{m.other.display_name}</b></div>
                {m.canChat
                  ? <Link className="btn btn--primary btn--sm" to={`/app/match/${m.id}`}><MessageCircle size={14} /> Open chat</Link>
                  : <p className="muted"><Lock size={12} /> Chat pauses while you're at different levels.</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="card__title">Suggested for you</h2>
        {sugg.length === 0 && <p className="muted">No one new at your level yet. Check back soon — new people join every day.</p>}
        <div className="grid grid--3">
          {sugg.map((s) => (
            <div key={s.user.id} className="card card--flat">
              <div className="row">
                <span className="avatar avatar--lg">{s.user.display_name[0]}</span>
                <div><b>{s.user.display_name}</b><p className="muted">{Math.round(s.score * 100)}% compatible</p></div>
              </div>
              <p className="muted">{s.why}</p>
              <div className="row row--wrap">{s.user.interests.slice(0, 5).map((i) => <Pill key={i} tone={s.shared.includes(i) ? "soft" : "sky"}>{i}</Pill>)}</div>
              <Button variant="secondary" onClick={() => request(s.user.id)}><UserPlus size={16} /> Say hi</Button>
            </div>
          ))}
        </div>
        {outgoing.length > 0 && <p className="muted">Waiting for an answer from: {outgoing.map((m) => m.other.display_name).join(", ")}</p>}
      </div>
    </>
  );
}
