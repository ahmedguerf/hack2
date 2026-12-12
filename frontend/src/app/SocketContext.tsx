import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL, getToken } from "../lib/api";
import { useAuth } from "./AuthContext";
import { useToasts } from "./Toasts";

const Ctx = createContext<Socket | null>(null);
export const useSocket = () => useContext(Ctx);

/** One WebSocket connection per signed-in user (community rooms, DMs, notifications). */
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast, progress } = useToasts();
  const [socket, setSocket] = useState<Socket | null>(null);
  const userId = user?.role === "patient" ? user.id : undefined;

  useEffect(() => {
    if (!userId) return;
    const s = io(API_URL || undefined, { auth: { token: getToken() }, transports: ["websocket"] });
    s.on("progress:update", progress);
    s.on("match:request", (p: { from: string }) => toast(`${p.from} would like to connect with you`, "info"));
    s.on("match:accepted", (p: { by: string }) => toast(`${p.by} accepted your match request`, "info"));
    s.on("dm:notify", (p: { from: string; matchId: string }) => {
      if (!location.pathname.endsWith(p.matchId)) toast(`New message from ${p.from}`, "info");
    });
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); };
  }, [userId, toast, progress]);

  return <Ctx.Provider value={socket}>{children}</Ctx.Provider>;
}

/** Emit with acknowledgement; rejects with the server's error message. */
export function emitAck(socket: Socket, event: string, payload: unknown) {
  return new Promise<void>((resolve, reject) =>
    socket.timeout(8000).emit(event, payload, (err: unknown, res: { ok: boolean; error?: string }) => {
      if (err) reject(new Error("The server didn't answer"));
      else if (!res?.ok) reject(new Error(res?.error ?? "Error"));
      else resolve();
    }),
  );
}
