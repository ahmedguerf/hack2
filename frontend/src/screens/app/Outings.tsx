import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarPlus, CheckCircle2, ExternalLink, Film, MapPin, Send, Sparkles, Ticket, X } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { useSocket, emitAck } from "../../app/SocketContext";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import { Locked } from "../../components/Locked";
import { canUse } from "../../lib/access";
import type { ProgressDelta, PublicUser } from "../../lib/types";
import { useLive } from "./useProgress";

export interface Suggestion {
  id: string; kind: "movie" | "event" | "idea"; title: string; subtitle: string; description: string;
  interest: string | null; date: string | null; image: string | null; url: string | null; why: string; step: string;
}
type Outing = { id: string; kind: string; title: string; with_whom: string; comfort: number | null; note: string | null; created_at: string };
type MatchRow = { id: string; status: string; other: PublicUser; canChat: boolean };

const KIND_ICON = { movie: Film, event: Ticket, idea: MapPin } as const;
const COMFORT = ["Very hard", "Hard", "Okay", "Fairly easy", "Easy"];

export default function Outings() {
  const { user } = useAuth();
  const open = canUse(user?.level, "outings");
  const { data, error } = useLive<{ suggestions: Suggestion[]; sources: { movies: boolean; events: boolean }; city: string | null }>(open ? "/society/suggestions" : null);
  const { data: hist, reload } = useLive<{ outings: Outing[] }>(open ? "/society/outings" : null);
  const [checkIn, setCheckIn] = useState<{ kind: string; title: string; ref: string | null } | null>(null);
  const [share, setShare] = useState<Suggestion | null>(null);
  const navigate = useNavigate();
  if (!user) return null;
  if (!open) return <Locked feature="outings" />;

  const propose = (s: Suggestion) => navigate("/app/events?new=1", { state: { from: s } });

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Out in the world</p>
          <h1 className="page-title">Outings for you</h1>
          <p className="page-sub">Real things to do around your interests{data?.city ? ` in ${data.city}` : ""}. Start small: going is already a win, talking is a bonus.</p>
        </div>
        <Button variant="secondary" onClick={() => setCheckIn({ kind: "idea", title: "", ref: null })}><CheckCircle2 size={16} /> I went out</Button>
      </div>

      {data && (!data.sources.movies || !data.sources.events) && (
        <div className="card card--soft" style={{ padding: "10px 16px" }}>
          <p className="muted">
            {!data.sources.movies && "Live cinema listings need a free TMDB key (TMDB_API_KEY). "}
            {!data.sources.events && "Live events need a free Ticketmaster key and a city on your profile. "}
            Meanwhile you get activity ideas with a search link.
          </p>
        </div>
      )}

      {error ? <p className="error">{error}</p> : !data ? <p className="muted">Finding outings that fit you…</p> : (
        <div className="grid grid--3">
          {data.suggestions.map((s) => {
            const Icon = KIND_ICON[s.kind];
            return (
              <div key={s.id} className="card outing">
                {s.image ? <img className="outing__img" src={s.image} alt="" loading="lazy" /> : <div className="outing__ph"><Icon size={34} /></div>}
                <div className="row row--between"><Pill tone="soft"><Icon size={12} /> {s.kind === "movie" ? "In cinemas" : s.kind === "event" ? "Event" : "Idea"}</Pill>{s.interest && <Pill tone="mist">{s.interest}</Pill>}</div>
                <h2 className="card__title">{s.title}</h2>
                {s.subtitle && <p className="muted">{s.subtitle}</p>}
                <p className="muted">{s.description}</p>
                <p><Sparkles size={13} style={{ verticalAlign: -2 }} /> {s.why}</p>
                <p className="outing__step">{s.step}</p>
                <div className="row row--wrap" style={{ marginTop: "auto" }}>
                  {s.url && <a className="btn btn--ghost btn--sm" href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> {s.kind === "idea" ? "Find near me" : "Details"}</a>}
                  {user.level >= 2 && <Button variant="secondary" className="btn--sm" onClick={() => setShare(s)}><Send size={14} /> Share with a match</Button>}
                  {user.level >= 3 && <Button variant="secondary" className="btn--sm" onClick={() => propose(s)}><CalendarPlus size={14} /> Propose to the community</Button>}
                  <Button className="btn--sm" onClick={() => setCheckIn({ kind: s.kind, title: s.title, ref: s.url })}><CheckCircle2 size={14} /> I went</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="card">
        <h2 className="card__title">Your outings</h2>
        {!hist?.outings.length ? <p className="muted">No outings yet. Your first one earns the "Brave step" badge.</p> : hist.outings.map((o) => (
          <div key={o.id} className="review">
            <p><strong>{o.title}</strong> <span className="muted">· {new Date(o.created_at).toLocaleDateString()} · {o.with_whom === "alone" ? "on my own" : o.with_whom === "match" ? "with a match" : "with a group"}</span></p>
            {o.comfort && <p className="muted">Felt: {COMFORT[o.comfort - 1]}</p>}
            {o.note && <p className="muted">“{o.note}”</p>}
          </div>
        ))}
      </div>

      {checkIn && <CheckIn initial={checkIn} onClose={() => setCheckIn(null)} onDone={() => { setCheckIn(null); reload(); }} />}
      {share && <ShareWithMatch s={share} onClose={() => setShare(null)} />}
    </>
  );
}

function CheckIn({ initial, onClose, onDone }: { initial: { kind: string; title: string; ref: string | null }; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const { toast, progress } = useToasts();
  const [title, setTitle] = useState(initial.title);
  const [withWhom, setWithWhom] = useState("alone");
  const [comfort, setComfort] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api<{ progress: ProgressDelta }>("/society/outings", { body: { kind: initial.kind, title, ref: initial.ref, with_whom: withWhom, comfort, note } });
      progress(r.progress);
      toast("Checked in. Going out took courage. Well done!");
      onDone();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="modal" onClick={onClose}>
      <div className="card modal__box" onClick={(e) => e.stopPropagation()}>
        <div className="row row--between"><h2 className="card__title">How did it go?</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        <label className="label">Where did you go?<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Cinema, exhibition, market…" /></label>
        <div className="label">With whom?
          <div className="row row--wrap">
            {[["alone", "On my own"], ["match", "With a match"], ["group", "With a group"]].filter(([k]) => k === "alone" || (k === "match" && (user?.level ?? 1) >= 2) || (k === "group")).map(([k, l]) => (
              <button key={k} type="button" className={`chip ${withWhom === k ? "chip--on" : ""}`} onClick={() => setWithWhom(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="label">How did it feel?
          <div className="row row--wrap">{COMFORT.map((c, i) => <button key={c} type="button" className={`chip ${comfort === i + 1 ? "chip--on" : ""}`} onClick={() => setComfort(i + 1)}>{c}</button>)}</div>
        </div>
        <label className="label">One thing that went better than expected (optional)<textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <Button onClick={submit} disabled={busy || title.trim().length < 2}>{busy ? "Saving…" : "Check in"}</Button>
      </div>
    </div>
  );
}

function ShareWithMatch({ s, onClose }: { s: Suggestion; onClose: () => void }) {
  const socket = useSocket();
  const { toast, progress } = useToasts();
  const [matches, setMatches] = useState<MatchRow[] | null>(null);
  useEffect(() => { api<{ matches: MatchRow[] }>("/match").then((r) => setMatches(r.matches.filter((m) => m.status === "accepted" && m.canChat))).catch((e) => toast(e.message)); }, [toast]);
  const text = `Hey! What do you think about going to "${s.title}"${s.subtitle ? ` (${s.subtitle})` : ""}?${s.url ? ` ${s.url}` : ""}`;
  const send = async (m: MatchRow) => {
    if (!socket) return toast("Not connected yet, try again in a second.");
    try {
      await emitAck(socket, "dm:message", { matchId: m.id, content: text });
      const r = await api<{ progress: ProgressDelta }>("/progress/event", { body: { event: "outing_shared" } });
      progress(r.progress);
      toast(`Sent to ${m.other.display_name}.`);
      onClose();
    } catch (e) { toast((e as Error).message); }
  };
  return (
    <div className="modal" onClick={onClose}>
      <div className="card modal__box" onClick={(e) => e.stopPropagation()}>
        <div className="row row--between"><h2 className="card__title">Share with a match</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        <p className="muted">Message: “{text}”</p>
        {!matches ? <p className="muted">Loading…</p> : !matches.length ? <p className="muted">No match to share with yet. <Link to="/app/match">Find someone with shared interests</Link>.</p> : matches.map((m) => (
          <div key={m.id} className="row row--between" style={{ padding: "6px 0" }}>
            <span>{m.other.display_name}</span><Button className="btn--sm" onClick={() => send(m)}><Send size={14} /> Send</Button>
          </div>
        ))}
      </div>
    </div>
  );
}
