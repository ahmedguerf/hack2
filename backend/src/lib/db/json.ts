import fs from "node:fs";
import path from "node:path";
import type { Repo, User, ChallengeCompletion, UserBadge, PracticeSession, StressSession, Match, Message, Level, CommunityEvent, EventParticipant, Outing, ChallengeProof } from "../types";

/**
 * Local JSON-file store (used when Supabase isn't configured).
 * Every operation reads and writes the file synchronously, so the Next.js route bundles and the
 * Socket.IO server (same process, different module instances) always see the same data.
 */
interface Shape {
  users: User[]; completions: ChallengeCompletion[]; badges: UserBadge[];
  practice_sessions: PracticeSession[]; stress_sessions: StressSession[];
  matches: Match[]; messages: Message[];
  events: CommunityEvent[]; event_participants: EventParticipant[]; outings: Outing[]; proofs: ChallengeProof[];
}
const EMPTY: Shape = { users: [], completions: [], badges: [], practice_sessions: [], stress_sessions: [], matches: [], messages: [], events: [], event_participants: [], outings: [], proofs: [] };
const FILE = path.join(process.cwd(), "data", "db.json");

function load(): Shape {
  if (!fs.existsSync(FILE)) return structuredClone(EMPTY);
  return { ...structuredClone(EMPTY), ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
}
function save(d: Shape) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(d, null, 2));
}
function mutate<T>(fn: (d: Shape) => T): T {
  const d = load();
  const r = fn(d);
  save(d);
  return r;
}

export const jsonRepo: Repo = {
  async createUser(u) { return mutate((d) => { d.users.push(u); return u; }); },
  async getUserByEmail(email) { return load().users.find((u) => u.email === email) ?? null; },
  async getUserById(id) { return load().users.find((u) => u.id === id) ?? null; },
  async updateUser(id, patch) {
    return mutate((d) => {
      const u = d.users.find((x) => x.id === id);
      if (!u) throw new Error("User not found");
      Object.assign(u, patch);
      return u;
    });
  },
  async listUsersByLevel(level: Level) { return load().users.filter((u) => u.level === level && (u.role ?? "patient") === "patient"); },
  async listPatientsOfDoctor(doctorId) { return load().users.filter((u) => u.doctor_id === doctorId); },

  async addCompletion(c) { mutate((d) => { d.completions.push(c); }); },
  async listCompletions(userId) { return load().completions.filter((c) => c.user_id === userId); },
  async updateCompletion(id, patch) { mutate((d) => { const c = d.completions.find((x) => x.id === id); if (c) Object.assign(c, patch); }); },
  async addProof(p) { mutate((d) => { d.proofs.push(p); }); },
  async getProof(id) { return load().proofs.find((p) => p.id === id) ?? null; },
  async listProofs(userId, limit) { return load().proofs.filter((p) => p.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit); },
  async updateProof(id, patch) { mutate((d) => { const p = d.proofs.find((x) => x.id === id); if (p) Object.assign(p, patch); }); },

  async addBadge(b) { mutate((d) => { d.badges.push(b); }); },
  async listBadges(userId) { return load().badges.filter((b) => b.user_id === userId); },

  async addPracticeSession(s) { mutate((d) => { d.practice_sessions.push(s); }); },
  async listPracticeSessions(userId) {
    return load().practice_sessions.filter((s) => s.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async addStressSession(s) { mutate((d) => { d.stress_sessions.push(s); }); },
  async listStressSessions(userId) {
    return load().stress_sessions.filter((s) => s.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async createMatch(m) { return mutate((d) => { d.matches.push(m); return m; }); },
  async getMatch(id) { return load().matches.find((m) => m.id === id) ?? null; },
  async listMatches(userId) { return load().matches.filter((m) => m.user_a === userId || m.user_b === userId); },
  async updateMatch(id, patch) {
    return mutate((d) => {
      const m = d.matches.find((x) => x.id === id);
      if (!m) throw new Error("Match not found");
      Object.assign(m, patch);
      return m;
    });
  },

  async addMessage(m) { mutate((d) => { d.messages.push(m); }); },
  async listMessages(room, limit) { return load().messages.filter((m) => m.room === room).slice(-limit); },
  async countMessagesByUser(userId, prefix) {
    return load().messages.filter((m) => m.user_id === userId && m.room.startsWith(prefix)).length;
  },

  async createEvent(e) { return mutate((d) => { d.events.push(e); return e; }); },
  async getEvent(id) { return load().events.find((e) => e.id === id) ?? null; },
  async listEvents(fromIso) { return load().events.filter((e) => e.starts_at >= fromIso).sort((a, b) => a.starts_at.localeCompare(b.starts_at)); },
  async deleteEvent(id) { mutate((d) => { d.events = d.events.filter((e) => e.id !== id); d.event_participants = d.event_participants.filter((p) => p.event_id !== id); }); },
  async addParticipant(p) { mutate((d) => { if (!d.event_participants.some((x) => x.event_id === p.event_id && x.user_id === p.user_id)) d.event_participants.push(p); }); },
  async removeParticipant(eventId, userId) { mutate((d) => { d.event_participants = d.event_participants.filter((p) => !(p.event_id === eventId && p.user_id === userId)); }); },
  async listParticipants(eventId) { return load().event_participants.filter((p) => p.event_id === eventId); },
  async listEventsOfUser(userId) { return load().event_participants.filter((p) => p.user_id === userId).map((p) => p.event_id); },

  async addOuting(o) { mutate((d) => { d.outings.push(o); }); },
  async listOutings(userId) { return load().outings.filter((o) => o.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
};
