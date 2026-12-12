import type { Level } from "./types";

/** Community rooms are scoped to a level: you only see and join rooms for the level you are at. */
export interface Room { id: string; level: Level; name: string; topic: string; kind: "lounge" | "interest" | "event" }

export const ROOMS: Room[] = [
  { id: "l1-lounge", level: 1, name: "Practice lounge", topic: "Share how your practice sessions went.", kind: "lounge" },
  { id: "l1-wins", level: 1, name: "Small wins", topic: "Celebrate any step, however small.", kind: "lounge" },
  { id: "l1-tips", level: 1, name: "Calm tips", topic: "What helps you stay calm before speaking?", kind: "interest" },
  { id: "l2-tech", level: 2, name: "Tech talk", topic: "Gadgets, code, AI and everything digital.", kind: "interest" },
  { id: "l2-music", level: 2, name: "Music corner", topic: "What are you listening to this week?", kind: "interest" },
  { id: "l2-study", level: 2, name: "Study buddies", topic: "Classes, exams and presentations.", kind: "interest" },
  { id: "l2-sports", level: 2, name: "Sports chat", topic: "Matches, training and outdoor plans.", kind: "interest" },
  { id: "l3-event", level: 3, name: "Weekly community event", topic: "This week: \"A skill I'd like to learn\" — share and ask questions.", kind: "event" },
  { id: "l3-debate", level: 3, name: "Debate club", topic: "Friendly debates on a weekly topic.", kind: "interest" },
  { id: "l3-challenges", level: 3, name: "Group challenges", topic: "Team up on collaborative challenges.", kind: "interest" },
];

export const roomsForLevel = (level: Level) => ROOMS.filter((r) => r.level === level);
export const getRoom = (id: string) => ROOMS.find((r) => r.id === id);
