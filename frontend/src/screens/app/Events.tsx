import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, CalendarPlus, Globe, Lock, MapPin, Users, X } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import { ChatRoom } from "../../components/ChatRoom";
import { INTERESTS } from "../../lib/profile";
import type { ChatMsg, ProgressDelta } from "../../lib/types";
import type { Suggestion } from "./Outings";

export interface CommunityEvent {
  id: string; host_id: string; host_name: string; title: string; description: string; interest: string | null;
  starts_at: string; mode: "online" | "in_person"; location: string | null; capacity: number;
  source: { kind: string; title: string; url?: string | null } | null;
  participants: { user_id: string; display_name: string }[]; count: number; joined: boolean; isHost: boolean;
}

const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Locked() {
  return (
    <div className="card card--soft" style={{ alignItems: "center", textAlign: "center", padding: 40 }}>
      <Lock size={28} />
      <h2 className="card__title">Community events open at Level 3</h2>
      <p className="muted">Keep practising and connecting: you'll join and host group activities here. Meanwhile, <Link to="/app/outings">outings</Link> are open to you.</p>
    </div>
  );
}

export default function Events() {
  const { user } = useAuth();
  const { toast } = useToasts();
  const [events, setEvents] = useState<CommunityEvent[] | null>(null);
  const [params, setParams] = useSearchParams();
  const from = (useLocation().state as { from?: Suggestion } | null)?.from;
  const creating = params.get("new") === "1";
  const load = () => api<{ events: CommunityEvent[] }>("/events").then((r) => setEvents(r.events)).catch((e) => toast(e.message));
  useEffect(() => { if ((user?.level ?? 1) >= 3) load(); }, [user?.level]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return null;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Level 3 · Community</p>
          <h1 className="page-title">Community events</h1>
          <p className="page-sub">Small group activities, online or in person, created by members. Join one, or host your own.</p>
        </div>
        {user.level >= 3 && <Button onClick={() => setParams({ new: "1" })}><CalendarPlus size={16} /> Host an event</Button>}
      </div>
      {user.level < 3 ? <Locked /> : !events ? <p className="muted">Loading…</p> : events.length === 0 ? (
        <div className="card card--soft"><p className="muted">No upcoming events yet. Be the first to host one: a movie night, a walk, an online game…</p></div>
      ) : (
        <div className="grid grid--3">
          {events.map((e) => (
            <Link key={e.id} to={`/app/events/${e.id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="row row--between">
                <Pill tone="soft">{e.mode === "online" ? <><Globe size={12} /> Online</> : <><MapPin size={12} /> In person</>}</Pill>
                {e.interest && <Pill tone={user.interests.includes(e.interest) ? "ink" : "mist"}>{e.interest}</Pill>}
              </div>
              <h2 className="card__title">{e.title}</h2>
              <p className="muted"><CalendarDays size={13} style={{ verticalAlign: -2 }} /> {when(e.starts_at)}</p>
              <p className="muted"><Users size={13} style={{ verticalAlign: -2 }} /> {e.count}/{e.capacity} · hosted by {e.isHost ? "you" : e.host_name}</p>
              {e.joined && <Pill tone="mist">{e.isHost ? "You're hosting" : "You're going"}</Pill>}
            </Link>
          ))}
        </div>
      )}
      {creating && user.level >= 3 && <CreateEvent from={from} onClose={() => setParams({})} />}
    </>
  );
}

function CreateEvent({ from, onClose }: { from?: Suggestion; onClose: () => void }) {
  const { user } = useAuth();
  const { toast, progress } = useToasts();
  const navigate = useNavigate();
  const tomorrow = useMemo(() => { const d = new Date(Date.now() + 86400_000); d.setHours(18, 0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }, []);
  const [f, setF] = useState({
    title: from ? (from.kind === "movie" ? `Movie night: ${from.title}` : from.title) : "",
    description: from ? `${from.description}\n\n${from.why}` : "",
    interest: from?.interest ?? user?.interests[0] ?? "",
    starts_at: from?.date && from.date > new Date().toISOString().slice(0, 10) ? `${from.date}T18:00` : tomorrow,
    mode: from ? "in_person" : "online", location: "", capacity: 6,
  });
  const set = (k: keyof typeof f, v: string | number) => setF((x) => ({ ...x, [k]: v }));
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api<{ event: CommunityEvent; progress: ProgressDelta }>("/events", {
        body: { ...f, starts_at: new Date(f.starts_at).toISOString(), source: from ? { kind: from.kind, title: from.title, url: from.url } : null },
      });
      progress(r.progress);
      toast("Event created. Others at Level 3 can now join.");
      navigate(`/app/events/${r.event.id}`);
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="modal" onClick={onClose}>
      <div className="card modal__box" onClick={(e) => e.stopPropagation()}>
        <div className="row row--between"><h2 className="card__title">Host an event</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        {from && <p className="muted">From the outing suggestion “{from.title}”.</p>}
        <label className="label">Title<input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Board games evening" /></label>
        <label className="label">Description<textarea className="textarea" rows={3} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="What will you do? Anything to know before coming?" /></label>
        <div className="grid grid--2" style={{ gap: 12 }}>
          <label className="label">When<input className="input" type="datetime-local" value={f.starts_at} onChange={(e) => set("starts_at", e.target.value)} /></label>
          <label className="label">Interest<select className="select" value={f.interest} onChange={(e) => set("interest", e.target.value)}><option value="">General</option>{INTERESTS.map((i) => <option key={i}>{i}</option>)}</select></label>
        </div>
        <div className="row row--wrap">
          <button type="button" className={`chip ${f.mode === "online" ? "chip--on" : ""}`} onClick={() => set("mode", "online")}>Online</button>
          <button type="button" className={`chip ${f.mode === "in_person" ? "chip--on" : ""}`} onClick={() => set("mode", "in_person")}>In person</button>
        </div>
        <div className="grid grid--2" style={{ gap: 12 }}>
          <label className="label">{f.mode === "online" ? "Link (optional)" : "Place"}<input className="input" value={f.location} onChange={(e) => set("location", e.target.value)} placeholder={f.mode === "online" ? "Video call link" : "Public place, e.g. cinema lobby"} /></label>
          <label className="label">Max people<input className="input" type="number" min={2} max={50} value={f.capacity} onChange={(e) => set("capacity", Number(e.target.value))} /></label>
        </div>
        {f.mode === "in_person" && <p className="muted">Safety: meet in a public place, and tell someone you trust where you're going.</p>}
        <Button onClick={submit} disabled={busy || f.title.trim().length < 3}>{busy ? "Creating…" : "Create event"}</Button>
      </div>
    </div>
  );
}

export function EventDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const { toast, progress } = useToasts();
  const navigate = useNavigate();
  const [data, setData] = useState<{ event: CommunityEvent; messages: ChatMsg[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api<{ event: CommunityEvent; messages: ChatMsg[] }>(`/events/${id}`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const join = useMemo(() => ({ event: "event:join", payload: { eventId: id } }), [id]);
  if ((user?.level ?? 1) < 3) return <Locked />;
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  const e = data.event;

  const act = async (fn: () => Promise<unknown>) => { try { await fn(); load(); } catch (err) { toast((err as Error).message); } };
  return (
    <>
      <div className="page-head">
        <Link to="/app/events" className="icon-btn" aria-label="Back"><ArrowLeft size={18} /></Link>
        <div className="page-head__text">
          <p className="eyebrow">{e.mode === "online" ? "Online" : "In person"}{e.interest ? ` · ${e.interest}` : ""}</p>
          <h1 className="page-title">{e.title}</h1>
          <p className="page-sub">{when(e.starts_at)} · {e.count}/{e.capacity} going · hosted by {e.isHost ? "you" : e.host_name}</p>
        </div>
        {e.isHost ? <Button variant="danger" onClick={() => act(async () => { await api(`/events/${e.id}`, { method: "DELETE" }); navigate("/app/events"); })}>Cancel event</Button>
          : e.joined ? <Button variant="secondary" onClick={() => act(() => api(`/events/${e.id}/join`, { method: "DELETE" }))}>Leave</Button>
            : <Button disabled={e.count >= e.capacity} onClick={() => act(async () => { const r = await api<{ progress: ProgressDelta }>(`/events/${e.id}/join`, { body: {} }); progress(r.progress); toast("You're going! Say hi in the group chat."); })}>{e.count >= e.capacity ? "Full" : "Join"}</Button>}
      </div>
      <div className="grid grid--2">
        <div className="card">
          {e.description && <p style={{ whiteSpace: "pre-wrap" }}>{e.description}</p>}
          {e.location && <p className="muted">{e.mode === "online" ? <Globe size={13} /> : <MapPin size={13} />} {e.location}</p>}
          {e.source?.url && <a className="muted" href={e.source.url} target="_blank" rel="noreferrer">About “{e.source.title}”</a>}
          <h2 className="card__title" style={{ marginTop: 8 }}>Who's going</h2>
          <div className="row row--wrap">{e.participants.map((p) => <Pill key={p.user_id} tone={p.user_id === e.host_id ? "ink" : "soft"}>{p.display_name}{p.user_id === e.host_id ? " · host" : ""}</Pill>)}</div>
          {(e.joined || e.isHost) && new Date(e.starts_at).getTime() < Date.now() && (
            <Link to="/app/outings" className="btn btn--secondary btn--sm">Check in after the event</Link>
          )}
        </div>
        <div className="card" style={{ height: 460 }}>
          <h2 className="card__title">Group chat</h2>
          {e.joined || e.isHost ? (
            <ChatRoom room={`event:${e.id}`} join={join} messageEvent="event:message" initial={data.messages}
              send={(content) => ({ event: "event:message", payload: { eventId: e.id, content } })}
              suggestions={["Hi everyone! Looking forward to it.", "Is anyone else a bit nervous? It's my first event.", "Where exactly should we meet?"]} />
          ) : <p className="muted">Join the event to talk with the group.</p>}
        </div>
      </div>
    </>
  );
}
