import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Hash, Users } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../app/AuthContext";
import { useSocket } from "../../app/SocketContext";
import { ChatRoom } from "../../components/ChatRoom";
import { Pill } from "../../components/Pill";
import { Locked } from "../../components/Locked";
import { canUse } from "../../lib/access";
import type { ChatMsg } from "../../lib/types";

type Room = { id: string; level: number; name: string; topic: string; kind: string; online: number };

export default function Community() {
  const { user } = useAuth();
  const socket = useSocket();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [history, setHistory] = useState<ChatMsg[]>([]);
  const [online, setOnline] = useState<Record<string, number>>({});

  const open = canUse(user?.level, "community");
  useEffect(() => {
    if (!open) return;
    api<{ rooms: Room[] }>("/community/rooms").then((r) => { setRooms(r.rooms); setActive(r.rooms[0]?.id ?? null); });
  }, [user?.level, open]);

  useEffect(() => {
    if (!active) return;
    api<{ messages: ChatMsg[] }>(`/community/rooms/${active}/messages`).then((r) => setHistory(r.messages)).catch(() => setHistory([]));
  }, [active]);

  useEffect(() => {
    if (!socket) return;
    const onPresence = (p: { room: string; online: number }) => setOnline((o) => ({ ...o, [p.room.replace("community:", "")]: p.online }));
    socket.on("room:presence", onPresence);
    return () => { socket.off("room:presence", onPresence); };
  }, [socket]);

  const room = rooms.find((r) => r.id === active);
  const join = useMemo(() => ({ event: "community:join", payload: { roomId: active } }), [active]);

  if (!open) return <Locked feature="community" />;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Community · Level {user?.level}</p>
          <h1 className="page-title">Community</h1>
          <p className="page-sub">{user?.level === 3 ? "You can join the Level 2 rooms and the Level 3 rooms." : "Rooms for Level 2 members."} Be kind — everyone here is taking steps too.</p>
        </div>
      </div>
      <div className="split">
        <div className="card" style={{ gap: 6, overflowY: "auto" }}>
          <p className="eyebrow" style={{ padding: "0 12px" }}>Rooms</p>
          {rooms.map((r) => (
            <button key={r.id} className={`list-item ${r.id === active ? "list-item--on" : ""}`} onClick={() => setActive(r.id)}>
              <span className="tile" style={{ width: 36, height: 36 }}>{r.kind === "event" ? <CalendarDays size={16} /> : <Hash size={16} />}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="list-item__title" style={{ display: "block" }}>{r.name}{user?.level === 3 && <span className="muted" style={{ fontSize: 11 }}> · L{r.level}</span>}</span>
                <span className="muted" style={{ fontSize: 12 }}><span className="dot" /> {online[r.id] ?? r.online} online</span>
              </span>
            </button>
          ))}
        </div>
        <div className="card" style={{ minHeight: 0 }}>
          {room && <>
            <div className="row row--between">
              <div><h2 className="card__title">{room.name}</h2><p className="muted">{room.topic}</p></div>
              <Pill tone="mist"><Users size={14} /> {online[room.id] ?? room.online}</Pill>
            </div>
            <ChatRoom key={room.id} room={`community:${room.id}`} join={join} messageEvent="community:message" initial={history}
              send={(content) => ({ event: "community:message", payload: { roomId: room.id, content } })} placeholder={`Message #${room.name}`} />
          </>}
        </div>
      </div>
    </>
  );
}
