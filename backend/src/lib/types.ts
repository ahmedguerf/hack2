export type Level = 1 | 2 | 3;

export type Role = "patient" | "doctor";

/** Clinical information entered by the doctor. Private: never shown to other users, never used for matching. */
export interface Clinical {
  diagnosed?: "yes" | "no";
  notes?: string;
  assessment?: Record<string, string | null>; // category -> never | rarely | sometimes | often | almost-always
  assessed_at?: string;
}

export interface User {
  id: string;
  role: Role;
  doctor_id: string | null;      // patients: the doctor who created the account
  assigned_level: Level;         // level set by the doctor after examination
  email: string;
  password_hash: string;
  display_name: string;
  interests: string[];
  language: string;
  availability: string; // e.g. "evenings"
  city?: string | null;     // for real-world suggestions (cinema, events)
  country?: string | null;  // ISO 3166-1 alpha-2, e.g. "TN", "FR"
  comm_prefs: string[]; // "text" | "voice" | "group"
  xp: number;
  level: Level; // level the user chose to be at (<= unlocked)
  streak: number;
  last_active_date: string | null; // YYYY-MM-DD
  onboarding: Clinical; // clinical data (doctor-only)
  created_at: string;
}
export type PublicUser = Omit<User, "password_hash" | "email" | "onboarding" | "doctor_id" | "city" | "country">;

export interface ChallengeCompletion { id: string; user_id: string; challenge_id: string; date: string; xp: number; created_at: string }
export interface UserBadge { id: string; user_id: string; badge_id: string; created_at: string }

export interface PracticeSession {
  id: string; user_id: string;
  kind: "chat" | "meeting";
  scenario: string;
  transcript: { role: string; name?: string; content: string }[];
  feedback: Record<string, unknown> | null;
  avg_stress: number | null;
  created_at: string;
}

export interface StressSession {
  id: string; user_id: string;
  practice_session_id: string | null;
  scenario: string;
  baseline: Record<string, unknown>;
  timeline: { t: number; score: number }[];
  avg_score: number; peak_score: number; alerts: number;
  created_at: string;
}

export interface Match {
  id: string; user_a: string; user_b: string;
  status: "pending" | "accepted" | "declined";
  score: number;
  created_at: string;
}

export interface Message {
  id: string; room: string; user_id: string; display_name: string;
  content: string; created_at: string;
}

/** Level 3: group activity created by a member (online or in person), with its own group chat. */
export interface CommunityEvent {
  id: string; host_id: string; host_name: string;
  title: string; description: string; interest: string | null;
  starts_at: string;              // ISO date-time
  mode: "online" | "in_person";
  location: string | null;        // address / venue / link
  capacity: number;
  source: { kind: "movie" | "event" | "idea"; title: string; url?: string | null } | null; // when created from an outing suggestion
  created_at: string;
}
export interface EventParticipant { event_id: string; user_id: string; display_name: string; created_at: string }

/** A real-world outing the patient did (check-in), with how it felt. */
export interface Outing {
  id: string; user_id: string;
  kind: "movie" | "event" | "idea" | "community_event";
  title: string; ref: string | null;
  with_whom: "alone" | "match" | "group";
  comfort: number | null;          // 1 (very hard) .. 5 (easy)
  note: string | null;
  created_at: string;
}

export interface Repo {
  createUser(u: User): Promise<User>;
  getUserByEmail(email: string): Promise<User | null>;
  getUserById(id: string): Promise<User | null>;
  updateUser(id: string, patch: Partial<User>): Promise<User>;
  listUsersByLevel(level: Level): Promise<User[]>; // patients only
  listPatientsOfDoctor(doctorId: string): Promise<User[]>;

  addCompletion(c: ChallengeCompletion): Promise<void>;
  listCompletions(userId: string): Promise<ChallengeCompletion[]>;

  addBadge(b: UserBadge): Promise<void>;
  listBadges(userId: string): Promise<UserBadge[]>;

  addPracticeSession(s: PracticeSession): Promise<void>;
  listPracticeSessions(userId: string): Promise<PracticeSession[]>;

  addStressSession(s: StressSession): Promise<void>;
  listStressSessions(userId: string): Promise<StressSession[]>;

  createMatch(m: Match): Promise<Match>;
  getMatch(id: string): Promise<Match | null>;
  listMatches(userId: string): Promise<Match[]>;
  updateMatch(id: string, patch: Partial<Match>): Promise<Match>;

  addMessage(m: Message): Promise<void>;
  listMessages(room: string, limit: number): Promise<Message[]>;
  countMessagesByUser(userId: string, roomPrefix: string): Promise<number>;

  createEvent(e: CommunityEvent): Promise<CommunityEvent>;
  getEvent(id: string): Promise<CommunityEvent | null>;
  listEvents(fromIso: string): Promise<CommunityEvent[]>;          // upcoming, soonest first
  deleteEvent(id: string): Promise<void>;
  addParticipant(p: EventParticipant): Promise<void>;
  removeParticipant(eventId: string, userId: string): Promise<void>;
  listParticipants(eventId: string): Promise<EventParticipant[]>;
  listEventsOfUser(userId: string): Promise<string[]>;             // event ids joined

  addOuting(o: Outing): Promise<void>;
  listOutings(userId: string): Promise<Outing[]>;
}
