export type Level = 1 | 2 | 3;
export type Role = "patient" | "doctor";
export interface Me {
  id: string; role: Role; doctor_id: string | null; assigned_level: Level; email: string; display_name: string; interests: string[]; language: string;
  availability: string; comm_prefs: string[]; xp: number; level: Level; streak: number;
  city?: string | null; country?: string | null;
  last_active_date: string | null; onboarding: Record<string, unknown>; created_at: string;
}
export interface PublicUser { id: string; display_name: string; interests: string[]; language: string; level: Level; xp: number; streak: number; availability: string; comm_prefs: string[] }
export interface Challenge { id: string; title: string; description: string; xp: number; minLevel: Level; difficulty?: "easy" | "medium" | "hard"; event: string | null; category: string; manual?: boolean; completed?: boolean; status?: ChallengeStatus; proofId?: string | null }
export type ChallengeStatus = "todo" | "awaiting_proof" | "completed" | "rejected";
export interface Badge { id: string; title: string; description: string; icon: string; earned?: boolean; earned_at?: string | null }
export interface ProgressDelta { xpGained: number; completed: Challenge[]; awaiting?: Challenge[]; newBadges: Badge[] }
export interface Persona { name: string; role: string; voice: string; style: string }
export interface Scenario { id: string; title: string; description: string; level: Level; personas: Persona[]; topics?: string[]; goal: string }
export interface AppConfig {
  db: string; llm: string; stt: "groq" | "browser"; tts: "groq" | "browser";
  alertBelow: { posture: number; voice: number }; autoSendSilenceMs: number;
  levels: { level: Level; name: string; minXp: number; description: string }[];
  badges: Badge[]; scenarios: Scenario[];
}
export interface ChatMsg { id: string; room: string; user_id: string; display_name: string; content: string; created_at: string }
