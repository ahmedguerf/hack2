import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { api } from "../../lib/api";
import { ChatRoom } from "../../components/ChatRoom";
import { Pill } from "../../components/Pill";
import type { ChatMsg } from "../../lib/types";

export default function DirectChat() {
  const { id = "" } = useParams();
  const [data, setData] = useState<{ other: { display_name: string; level: number }; messages: ChatMsg[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openers, setOpeners] = useState<string[]>([]);
  useEffect(() => { api(`/match/${id}/messages`).then(setData).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { api<{ openers: string[] }>(`/match/${id}/icebreakers`).then((r) => setOpeners(r.openers)).catch(() => {}); }, [id]);
  const join = useMemo(() => ({ event: "dm:join", payload: { matchId: id } }), [id]);

  return (
    <>
      <div className="page-head">
        <Link to="/app/match" className="icon-btn" aria-label="Back"><ArrowLeft size={18} /></Link>
        <div className="page-head__text">
          <h1 className="page-title">{data?.other.display_name ?? "Conversation"}</h1>
          <p className="page-sub">Take your time to reply — there's no rush here.</p>
        </div>
        {data && <Pill tone="mist">Both at Level {data.other.level}</Pill>}
      </div>
      <div className="card" style={{ height: "calc(100vh - 190px)", minHeight: 400 }}>
        {error ? <p className="error">{error}</p> : data && (
          <ChatRoom room={`dm:${id}`} join={join} messageEvent="dm:message" initial={data.messages} suggestions={openers}
            send={(content) => ({ event: "dm:message", payload: { matchId: id, content } })} />
        )}
      </div>
    </>
  );
}
