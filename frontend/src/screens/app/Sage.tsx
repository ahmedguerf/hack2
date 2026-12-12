import { useEffect, useRef, useState } from "react";
import { BookOpen, History, Mic, Save, Send, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { api } from "../../lib/api";
import { recordingProblemMessage, useListener, useSpeaker, type Recording } from "../../lib/voice";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import type { ProgressDelta } from "../../lib/types";

type Msg = { role: "user" | "assistant"; content: string; voice?: boolean; sources?: string[] };
type Saved = { id: string; created_at: string; summary: string | null; topics: string[]; next_goal: string | null; transcript?: { role: string; content: string }[] };

const STARTERS = ["I'd like to practise small talk", "Help me prepare for a presentation", "I want to share an opinion about music", "I feel nervous about a job interview"];

export default function Sage() {
  const { user, config } = useAuth();
  const { progress, toast } = useToasts();
  const greeting = `Hi ${user?.display_name ?? ""}, I'm Sage. This is a private space — no pressure, no judgment. What would you like to practise today?`;
  const [messages, setMessages] = useState<Msg[]>([{ role: "assistant", content: greeting }]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const { say, speaking, stop: stopSpeaking } = useSpeaker();
  const autoSend = useRef<(r: Recording) => void>(() => undefined);
  const mic = useListener(user?.language === "fr" ? "fr-FR" : "en-US", { onAutoStop: (r) => autoSend.current(r) });
  const log = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [savedCard, setSavedCard] = useState<Saved | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Saved[] | null>(null);
  const [openChat, setOpenChat] = useState<Saved | null>(null);
  const loadHistory = () => api<{ conversations: Saved[] }>("/ai/chat/history").then((r) => setHistory(r.conversations)).catch((e) => toast((e as Error).message));

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }); }, [messages, thinking, mic.interim]);

  const send = async (text: string, voice = false) => {
    const content = text.trim();
    if (!content || thinking) return;
    setSavedCard(null);
    const next = [...messages, { role: "user" as const, content, voice }];
    setMessages(next); setInput(""); setThinking(true);
    try {
      const r = await api<{ reply: string; sources: string[]; progress: ProgressDelta | null }>("/ai/chat", { body: { messages: next.map(({ role, content, voice }) => ({ role, content, voice })) } });
      setMessages((m) => [...m, { role: "assistant", content: r.reply, sources: r.sources }]);
      progress(r.progress);
      if (autoSpeak) say(r.reply, "hannah");
    } catch (e) {
      toast((e as Error).message);
    } finally { setThinking(false); }
  };

  autoSend.current = (rec) => {
    if (rec.text) { send(rec.text, true); return; }
    const msg = recordingProblemMessage(rec);
    if (msg) toast(msg);
  };

  const toggleMic = async () => {
    if (mic.listening) {
      autoSend.current(await mic.stop());
    } else {
      stopSpeaking();
      try { await mic.start(); } catch (e) { toast((e as Error).message); }
    }
  };

  const save = async () => {
    if (saving) return;
    stopSpeaking(); setSaving(true);
    try {
      const r = await api<{ saved: boolean; reason?: string; session?: Saved; newBadges: ProgressDelta["newBadges"]; progress?: ProgressDelta }>("/ai/chat/end", { body: { messages: messages.map(({ role, content }) => ({ role, content })) } });
      if (!r.saved) { toast(r.reason ?? "Nothing to save yet."); return; }
      toast("Conversation saved. Sage will remember it next time.");
      progress(r.progress ?? { xpGained: 0, completed: [], newBadges: r.newBadges ?? [] });
      setSavedCard(r.session ?? null);
      setHistory(null);
      setMessages([{ role: "assistant", content: greeting }]);
    } catch (e) {
      toast(`Couldn't save: ${(e as Error).message}`);
    } finally { setSaving(false); }
  };
  const userCount = messages.filter((m) => m.role === "user").length;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Level 1 · AI practice</p>
          <h1 className="page-title">Talk with Sage</h1>
          <p className="page-sub">Speak or type. Sage answers out loud if you want — everything stays private.</p>
        </div>
        <Pill tone="mist">Voice: {config?.stt === "groq" ? "Groq Whisper" : "browser"} / {config?.tts === "groq" ? "Groq TTS" : "browser"}</Pill>
        <button className={`icon-btn ${autoSpeak ? "icon-btn--on" : ""}`} onClick={() => { setAutoSpeak(!autoSpeak); stopSpeaking(); }} title="Read replies aloud">
          {autoSpeak ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        <Button variant="ghost" onClick={() => { setShowHistory(!showHistory); if (!history) loadHistory(); }}><History size={16} /> Past conversations</Button>
        <Button variant="secondary" onClick={save} disabled={userCount < 1 || saving || thinking} title={userCount < 1 ? "Say something to Sage first" : "Save this conversation"}>
          <Save size={16} /> {saving ? "Saving…" : "End & save"}
        </Button>
      </div>
      {config?.llm === "mock" && (
        <div className="card card--soft" style={{ padding: "10px 16px" }}>
          <p className="muted"><strong>Demo mode:</strong> no AI key is configured. Sage answers with the built-in engine (knowledge base + your context), which is limited. Add a free <code>GROQ_API_KEY</code> in <code>backend/.env</code> for real conversations.</p>
        </div>
      )}
      {savedCard && (
        <div className="card card--soft">
          <div className="row row--between"><h2 className="card__title">Saved: {new Date(savedCard.created_at).toLocaleString()}</h2><button className="icon-btn" onClick={() => setSavedCard(null)} aria-label="Close"><X size={16} /></button></div>
          <p>{savedCard.summary}</p>
          {savedCard.topics.length > 0 && <div className="sources">{savedCard.topics.map((t) => <span key={t}>{t}</span>)}</div>}
          {savedCard.next_goal && <p className="muted"><strong>Your goal:</strong> {savedCard.next_goal}</p>}
        </div>
      )}
      {showHistory && (
        <div className="card">
          <h2 className="card__title">Past conversations</h2>
          {!history ? <p className="muted">Loading…</p> : history.length === 0 ? <p className="muted">No saved conversations yet.</p> : history.map((h) => (
            <button key={h.id} className="history-item" onClick={() => setOpenChat(openChat?.id === h.id ? null : h)}>
              <span className="muted">{new Date(h.created_at).toLocaleString()}</span>
              <span>{h.summary ?? `${h.transcript?.filter((m) => m.role === "user").length ?? 0} messages`}</span>
              {openChat?.id === h.id && h.transcript?.map((m, i) => (
                <span key={i} className="muted" style={{ paddingLeft: 8 }}><strong>{m.role === "user" ? "You" : "Sage"}:</strong> {m.content}</span>
              ))}
            </button>
          ))}
        </div>
      )}

      <div className="card" style={{ height: "calc(100vh - 190px)", minHeight: 420 }}>
        <div className="chat">
          <div className="chat__log" ref={log}>
            {messages.map((m, i) => (
              <div key={i} className={`bubble ${m.role === "user" ? "bubble--me" : "bubble--them"}`}>
                {m.role === "assistant" && <div className="bubble__meta"><Sparkles size={12} /> Sage</div>}
                {m.voice && <div className="bubble__meta"><Mic size={12} /> voice</div>}
                {m.content}
                {!!m.sources?.length && <div className="sources" title="Techniques Sage used from its knowledge base">{m.sources.map((s) => <span key={s}><BookOpen size={10} /> {s}</span>)}</div>}
              </div>
            ))}
            {mic.listening && <div className="bubble bubble--me" style={{ opacity: 0.6 }}>{mic.interim || "Listening…"}</div>}
            {(thinking || mic.busy) && <div className="bubble bubble--them" style={{ opacity: 0.7 }}>{mic.busy ? "Transcribing…" : "Sage is thinking…"}</div>}
            {messages.length === 1 && (
              <div className="row row--wrap">{STARTERS.map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>
            )}
          </div>
          <form className="chat__bar" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <button type="button" className={`icon-btn ${mic.listening ? "icon-btn--rec" : ""}`} onClick={toggleMic} disabled={!mic.supported}
              title={mic.supported ? (mic.listening ? "Stop and send" : "Speak") : "Voice input isn't supported in this browser"}>
              {mic.listening ? <Square size={16} /> : <Mic size={18} />}
            </button>
            <input className="input" placeholder={mic.listening ? `Listening… sent automatically after ${Math.round(mic.silenceMs / 1000)} s of silence${mic.silentFor != null && mic.silentFor > 2000 ? ` (${Math.max(0, Math.ceil((mic.silenceMs - mic.silentFor) / 1000))} s)` : ""}` : "Type a message…"} value={input} onChange={(e) => setInput(e.target.value)} disabled={mic.listening} />
            {speaking && <button type="button" className="icon-btn" onClick={stopSpeaking} title="Stop voice"><VolumeX size={18} /></button>}
            <button type="submit" className="icon-btn icon-btn--on" disabled={!input.trim() || thinking} aria-label="Send"><Send size={18} /></button>
          </form>
        </div>
      </div>
    </>
  );
}
