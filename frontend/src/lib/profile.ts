export const INTERESTS = ["Technology", "Music", "Sports", "Gaming", "Books", "Movies", "Art", "Travel", "Science", "Cooking", "Languages", "Nature", "Photography", "Fitness", "Anime", "Volunteering"];
export const PREFS = [{ id: "text", label: "Text chat" }, { id: "voice", label: "Voice messages" }, { id: "group", label: "Small groups" }];
export const AVAILABILITY = [["mornings", "Mornings"], ["afternoons", "Afternoons"], ["evenings", "Evenings"], ["weekends", "Weekends"]];
export const LANGUAGES = [["en", "English"], ["fr", "Français"], ["ar", "العربية"], ["es", "Español"], ["de", "Deutsch"]];

/** The 8 areas of the orientation questionnaire, now assessed by the doctor. */
export const ASSESSMENT_AREAS = [
  "Speaking in front of others", "Starting conversations", "Group discussions", "Meeting new people",
  "Job interviews", "Expressing opinions", "Social events", "Academic & work activities",
];
export const SCALE = [
  { id: "never", label: "Never" }, { id: "rarely", label: "Rarely" }, { id: "sometimes", label: "Sometimes" },
  { id: "often", label: "Often" }, { id: "almost-always", label: "Almost always" },
] as const;

export const LEVEL_INFO = {
  1: { name: "Practice", text: "Private practice with the AI: Sage, simulations, calm coach. No contact with other users except the Level 1 community rooms." },
  2: { name: "Connect", text: "Everything in Level 1, plus matching and 1:1 chats with patients at the same level." },
  3: { name: "Community", text: "Everything in Level 2, plus community events, themed discussions and group challenges." },
} as const;

/** Suggests a starting level from the assessment (the doctor always decides). */
export function suggestLevel(assessment: Record<string, string | null>): 1 | 2 | 3 {
  const values = Object.values(assessment).filter(Boolean).map((v) => SCALE.findIndex((s) => s.id === v));
  if (!values.length) return 1;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return avg >= 2.5 ? 1 : avg >= 1.5 ? 2 : 3;
}

export function generatePassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const pick = () => chars[crypto.getRandomValues(new Uint32Array(1))[0] % chars.length];
  return Array.from({ length: 4 }, () => Array.from({ length: 3 }, pick).join("")).join("-");
}
