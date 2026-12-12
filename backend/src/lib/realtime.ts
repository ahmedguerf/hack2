import type { Server, Socket } from "socket.io";
import { assertCanChat } from "./events";
import { db } from "./db";
import { userFromToken } from "./auth";
import { getRoom } from "./community";
import { canEnterRoom, canPeer } from "./access";
import { HttpError, now, uid } from "./core";
import { recordEvents } from "./gamification";
import type { User } from "./types";

/**
 * Real-time chat over Socket.IO (WebSocket transport), in the same process as Next.js.
 * The io instance lives on globalThis so Next route bundles can emit too.
 *
 * Rules enforced server-side on every join and every message:
 *  - community rooms: open at Level 2; Level 3 can also enter Level 2 rooms (see access.ts)
 *  - direct messages: match accepted, user is part of it, and both users are at Level 2 or 3
 */
const g = globalThis as unknown as { __io?: Server };
export const getIO = () => g.__io;

export function emitToUser(userId: string, event: string, payload: unknown) {
  getIO()?.to(`user:${userId}`).emit(event, payload);
}
export function onlineCount(room: string) {
  return getIO()?.sockets.adapter.rooms.get(room)?.size ?? 0;
}

export async function assertCanDm(me: User, matchId: string) {
  const match = await db.getMatch(matchId);
  if (!match || (match.user_a !== me.id && match.user_b !== me.id)) throw new HttpError(404, "Conversation not found");
  if (match.status !== "accepted") throw new HttpError(403, "This match hasn't been accepted yet");
  const other = await db.getUserById(match.user_a === me.id ? match.user_b : match.user_a);
  if (!other) throw new HttpError(404, "User not found");
  if (!canPeer(me.level, other.level)) throw new HttpError(403, "Messages are available while you are both at Level 2 or 3");
  return { match, other };
}

type Ack = (res: { ok: boolean; error?: string }) => void;
const clean = (s: unknown) => String(s ?? "").trim().slice(0, 1000);

async function freshUser(socket: Socket) {
  const u = await db.getUserById(socket.data.userId);
  if (!u) throw new HttpError(401, "Not signed in");
  if (u.role === "doctor") throw new HttpError(403, "Community and chats are for patients");
  return u;
}

function handle(socket: Socket, event: string, fn: (payload: any) => Promise<void>) {
  socket.on(event, async (payload: unknown, ack?: Ack) => {
    try {
      await fn(payload);
      ack?.({ ok: true });
    } catch (e) {
      ack?.({ ok: false, error: e instanceof HttpError ? e.message : "Something went wrong" });
      if (!(e instanceof HttpError)) console.error(`[socket ${event}]`, e);
    }
  });
}

function emitPresence(io: Server, room: string) {
  io.to(room).emit("room:presence", { room, online: onlineCount(room) });
}

export function registerRealtime(io: Server) {
  g.__io = io;

  io.use(async (socket, next) => {
    const user = await userFromToken(socket.handshake.auth?.token);
    if (!user) return next(new Error("unauthorized"));
    socket.data.userId = user.id;
    next();
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.userId}`);

    handle(socket, "community:join", async ({ roomId }) => {
      const me = await freshUser(socket);
      const room = getRoom(roomId);
      if (!room) throw new HttpError(404, "Room not found");
      if (!canEnterRoom(me.level, room.level)) throw new HttpError(403, "This room is for members at another level");
      for (const r of socket.rooms) if (r.startsWith("community:")) { socket.leave(r); emitPresence(io, r); }
      socket.join(`community:${room.id}`);
      emitPresence(io, `community:${room.id}`);
    });

    handle(socket, "community:message", async ({ roomId, content }) => {
      const me = await freshUser(socket);
      const room = getRoom(roomId);
      const text = clean(content);
      if (!room || !canEnterRoom(me.level, room.level)) throw new HttpError(403, "You can't post in this room");
      if (!text) throw new HttpError(400, "Empty message");
      const msg = { id: uid(), room: `community:${room.id}`, user_id: me.id, display_name: me.display_name, content: text, created_at: now() };
      await db.addMessage(msg);
      io.to(msg.room).emit("community:message", msg);
      const p = await recordEvents(me.id, room.kind === "event" ? ["community_message", "community_event_message"] : ["community_message"]);
      if (p.awaiting.length || p.newBadges.length) socket.emit("progress:update", { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges });
    });

    handle(socket, "dm:join", async ({ matchId }) => {
      const me = await freshUser(socket);
      const { match } = await assertCanDm(me, matchId);
      socket.join(`dm:${match.id}`);
    });

    handle(socket, "dm:message", async ({ matchId, content }) => {
      const me = await freshUser(socket);
      const { match, other } = await assertCanDm(me, matchId);
      const text = clean(content);
      if (!text) throw new HttpError(400, "Empty message");
      const msg = { id: uid(), room: `dm:${match.id}`, user_id: me.id, display_name: me.display_name, content: text, created_at: now() };
      await db.addMessage(msg);
      io.to(msg.room).emit("dm:message", msg);
      emitToUser(other.id, "dm:notify", { matchId: match.id, from: me.display_name });
      const p = await recordEvents(me.id, ["dm_message"]);
      if (p.awaiting.length || p.newBadges.length) socket.emit("progress:update", { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges });
    });

    // Level 3 community events: group chat for host + participants
    handle(socket, "event:join", async ({ eventId }) => {
      const me = await freshUser(socket);
      const e = await assertCanChat(me, eventId);
      socket.join(`event:${e.id}`);
    });

    handle(socket, "event:message", async ({ eventId, content }) => {
      const me = await freshUser(socket);
      const e = await assertCanChat(me, eventId);
      const text = clean(content);
      if (!text) throw new HttpError(400, "Empty message");
      const msg = { id: uid(), room: `event:${e.id}`, user_id: me.id, display_name: me.display_name, content: text, created_at: now() };
      await db.addMessage(msg);
      io.to(msg.room).emit("event:message", msg);
      const p = await recordEvents(me.id, ["event_message"]);
      if (p.awaiting.length || p.newBadges.length) socket.emit("progress:update", { xpGained: p.xpGained, completed: p.completed, awaiting: p.awaiting, newBadges: p.newBadges });
    });

    socket.on("typing", ({ room }: { room: string }) => {
      if (socket.rooms.has(room)) socket.to(room).emit("typing", { room, userId: socket.data.userId });
    });

    socket.on("disconnecting", () => {
      const rooms = [...socket.rooms].filter((r) => r.startsWith("community:"));
      setTimeout(() => rooms.forEach((r) => emitPresence(io, r)), 50);
    });
  });
}
