import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { emitAck, useSocket } from "../app/SocketContext";
import { useAuth } from "../app/AuthContext";
import type { ChatMsg } from "../lib/types";

type Props = {
  room: string;                 // "community:<id>" or "dm:<matchId>"
  join: { event: string; payload: unknown };
  send: (content: string) => { event: string; payload: unknown };
  messageEvent: string;
  initial: ChatMsg[];
  placeholder?: string;
  suggestions?: string[];       // e.g. AI icebreakers: click to put in the input
};

/** Real-time chat over the shared Socket.IO connection. The server re-checks level rules on join and on every message. */
export function ChatRoom({ room, join, send, messageEvent, initial, placeholder, suggestions }: Props) {
  const socket = useSocket();
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMsg[]>(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);

  useEffect(() => setMessages(initial), [initial]);

  useEffect(() => {
    if (!socket) return;
    let typingTimer: number | undefined;
    const doJoin = () => emitAck(socket, join.event, join.payload).then(() => setError(null)).catch((e) => setError(e.message));
    doJoin();
    socket.on("connect", doJoin); // re-join after a reconnect
    const onMsg = (m: ChatMsg) => { if (m.room === room) setMessages((x) => (x.some((y) => y.id === m.id) ? x : [...x, m])); };
    const onTyping = (p: { room: string; userId: string }) => {
      if (p.room !== room || p.userId === user?.id) return;
      setTyping(true); clearTimeout(typingTimer); typingTimer = window.setTimeout(() => setTyping(false), 2500);
    };
    socket.on(messageEvent, onMsg);
    socket.on("typing", onTyping);
    return () => { socket.off("connect", doJoin); socket.off(messageEvent, onMsg); socket.off("typing", onTyping); clearTimeout(typingTimer); };
  }, [socket, room, messageEvent, JSON.stringify(join), user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || !socket) return;
    const s = send(content);
    try { await emitAck(socket, s.event, s.payload); setText(""); } catch (err) { setError((err as Error).message); }
  };

  const onType = (v: string) => {
    setText(v);
    if (socket && Date.now() - lastTyping.current > 1500) { lastTyping.current = Date.now(); socket.emit("typing", { room }); }
  };

  return (
    <div className="chat">
      <div className="chat__log" ref={log}>
        {messages.length === 0 && <p className="muted" style={{ textAlign: "center", marginTop: 24 }}>No messages yet. A simple "hi" is a great start.</p>}
        {messages.map((m) => {
          const mine = m.user_id === user?.id;
          return (
            <div key={m.id} className={`bubble ${mine ? "bubble--me" : "bubble--them"}`}>
              <div className="bubble__meta">{mine ? "You" : m.display_name} · {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
              {m.content}
            </div>
          );
        })}
      </div>
      <div className="typing">{typing ? "Someone is typing…" : ""}</div>
      {error && <p className="error">{error}</p>}
      {!!suggestions?.length && messages.length < 4 && (
        <div className="openers">
          <span className="muted">Ideas to start:</span>
          {suggestions.map((s) => <button key={s} type="button" className="chip" onClick={() => setText(s)}>{s}</button>)}
        </div>
      )}
      <form className="chat__bar" onSubmit={submit}>
        <input className="input" maxLength={1000} placeholder={placeholder ?? "Write a message…"} value={text} onChange={(e) => onType(e.target.value)} disabled={!socket} />
        <button className="icon-btn icon-btn--on" type="submit" disabled={!text.trim() || !socket} aria-label="Send"><Send size={16} /></button>
      </form>
    </div>
  );
}
