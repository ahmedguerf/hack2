import { canEnterRoom } from "./access";
import type { Level } from "./types";

/** Community rooms open at Level 2. Level 2 members see Level 2 rooms; Level 3 members see Level 2 and Level 3 rooms. */
export interface Room { id: string; level: Level; name: string; topic: string; kind: "lounge" | "interest" | "event" }

export const ROOMS: Room[] = [
  { id: "l2-lounge", level: 2, name: "Lounge", topic: "Say hello and share how your week went.", kind: "lounge" },
  { id: "l2-wins", level: 2, name: "Small wins", topic: "Celebrate any step, however small.", kind: "lounge" },
  { id: "l2-tech", level: 2, name: "Tech talk", topic: "Gadgets, code, AI and everything digital.", kind: "interest" },
  { id: "l2-music", level: 2, name: "Music corner", topic: "What are you listening to this week?", kind: "interest" },
  { id: "l2-study", level: 2, name: "Study buddies", topic: "Classes, exams and presentations.", kind: "interest" },
  { id: "l2-sports", level: 2, name: "Sports chat", topic: "Matches, training and outdoor plans.", kind: "interest" },
  { id: "l3-event", level: 3, name: "Weekly community event", topic: "This week: \"A skill I'd like to learn\" — share and ask questions.", kind: "event" },
  { id: "l3-debate", level: 3, name: "Debate club", topic: "Friendly debates on a weekly topic.", kind: "interest" },
  { id: "l3-challenges", level: 3, name: "Group challenges", topic: "Team up on collaborative challenges.", kind: "interest" },
];

export const roomsForLevel = (level: Level) => ROOMS.filter((r) => canEnterRoom(level, r.level));
export const getRoom = (id: string) => ROOMS.find((r) => r.id === id);
