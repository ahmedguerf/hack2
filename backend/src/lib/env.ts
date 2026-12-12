/** Central access to environment variables. A key that is empty or starts with "mock" means "not configured". */
export function isRealKey(v?: string | null): v is string {
  return !!v && !v.toLowerCase().startsWith("mock");
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  jwtSecret: process.env.JWT_SECRET ?? "dev-secret-change-me",

  /** Postgres connection string (Supabase: Project Settings > Database > Session pooler). Takes priority. */
  databaseUrl: process.env.DATABASE_URL ?? "",
  supabaseUrl: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  /** Secret / service-role key. The publishable key is not enough: RLS blocks it on every table. */
  supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "",

  llmProvider: (process.env.LLM_PROVIDER ?? "groq") as "groq" | "openrouter" | "gemini" | "mock",
  groqKey: process.env.GROQ_API_KEY ?? "",
  groqModel: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
  openrouterKey: process.env.OPENROUTER_API_KEY ?? "",
  openrouterModel: process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.3-70b-instruct:free",
  geminiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",

  sttProvider: (process.env.STT_PROVIDER ?? "groq") as "groq" | "mock",
  sttModel: process.env.STT_MODEL ?? "whisper-large-v3-turbo",
  ttsProvider: (process.env.TTS_PROVIDER ?? "groq") as "groq" | "mock",
  ttsModel: process.env.TTS_MODEL ?? "canopylabs/orpheus-v1-english",
  ttsVoice: process.env.TTS_VOICE ?? "hannah",

  // composure coach: a calm break is suggested when the posture or voice score (0-100, higher = better) drops below these
  postureAlert: Number(process.env.POSTURE_ALERT_BELOW ?? 45),
  voiceAlert: Number(process.env.VOICE_ALERT_BELOW ?? 45),
  autoSendSilenceMs: Number(process.env.AUTO_SEND_SILENCE_MS ?? 8000),

  // real-world suggestions (free keys): TMDB for films now in cinemas, Ticketmaster Discovery for events
  tmdbKey: process.env.TMDB_API_KEY ?? "",
  ticketmasterKey: process.env.TICKETMASTER_API_KEY ?? "",
  defaultCity: process.env.DEFAULT_CITY ?? "",
  defaultCountry: process.env.DEFAULT_COUNTRY ?? "",
  doctorInviteCode: process.env.DOCTOR_INVITE_CODE ?? "",
};

export const usePostgres = () => isRealKey(env.databaseUrl);
export const useSupabase = () => !usePostgres() && !!env.supabaseUrl && isRealKey(env.supabaseKey);
