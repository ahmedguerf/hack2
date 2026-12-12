import type { Challenge } from "./types";

/** Where to go to do a challenge. */
export function challengeLink(c: Challenge): string | null {
  if (!c.event) return null;
  if (c.event.startsWith("meeting_session:")) return `/app/simulate?scenario=${c.event.split(":")[1]}`;
  if (c.event.startsWith("chat_")) return "/app/sage";
  if (c.event === "calm_session") return "/app/simulate";
  if (c.event.startsWith("community")) return "/app/community";
  if (c.event === "match_request" || c.event === "dm_message") return "/app/match";
  if (c.event === "chat_saved") return "/app/sage";
  if (["breathing_done", "calm_pace", "example_given", "calm_session_strong", "steady_session"].includes(c.event)) return "/app/simulate";
  if (c.event.startsWith("outing_")) return "/app/outings";
  if (c.event.startsWith("event_")) return "/app/events";
  return null;
}

export const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
export const DIFFICULTY_COLOR = { easy: "#1f7a52", medium: "#b7791f", hard: "#b42318" } as const;
