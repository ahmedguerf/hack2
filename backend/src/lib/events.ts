import { db } from "./db";
import { HttpError } from "./core";
import type { CommunityEvent, User } from "./types";

/** Level 3 community events: only patients currently at Level 3 can see, create, join and chat. */
export function assertLevel3(me: User) {
  if (me.role === "doctor") throw new HttpError(403, "Community events are for patients");
  if (me.level < 3) throw new HttpError(403, "Community events open at Level 3");
}

export async function eventWithPeople(e: CommunityEvent, meId: string) {
  const people = await db.listParticipants(e.id);
  return { ...e, participants: people.map((p) => ({ user_id: p.user_id, display_name: p.display_name })), count: people.length, joined: people.some((p) => p.user_id === meId), isHost: e.host_id === meId };
}

/** Event chat is for the host and participants of an upcoming or recent event. */
export async function assertCanChat(me: User, eventId: string) {
  assertLevel3(me);
  const e = await db.getEvent(eventId);
  if (!e) throw new HttpError(404, "Event not found");
  const people = await db.listParticipants(e.id);
  if (e.host_id !== me.id && !people.some((p) => p.user_id === me.id)) throw new HttpError(403, "Join the event to use its group chat");
  return e;
}
