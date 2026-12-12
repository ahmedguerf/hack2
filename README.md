# RECONNECT AI

> AI prepares you. Humans connect you. Communities welcome you.

Monolithic MVP, split into two apps:

```
reconnect-ai/
├── frontend/   React 18 + Vite (Figma mockups + app screens)          → http://localhost:5173
└── backend/    Next.js 15 (API routes) + Socket.IO, one Node process   → http://localhost:4000
    ├── server.ts            custom server: Next.js handler + WebSockets on the same port
    ├── src/app/api/**       REST API
    ├── src/lib/             business logic (AI, stress, gamification, matching, realtime, db)
    ├── supabase/schema.sql  Postgres schema for Supabase
    └── data/db.json         local JSON store (used when Supabase isn't configured)
```

## Quick start

```bash
# 1. backend
cd backend
npm install
cp .env.example .env        # works as-is in mock mode; add real keys to enable AI
npm run dev                 # http://localhost:4000

# 2. frontend (second terminal)
cd frontend
npm install
npm run fetch-assets        # Figma SVGs (links expire after ~7 days)
npm run dev                 # http://localhost:5173  (proxies /api and /socket.io to :4000)
```

With the default `mock_*` keys everything still works: the LLM answers with scripted
replies, speech uses the browser's Web Speech API, and data goes to `backend/data/db.json`.

## Accounts: doctors create patients

1. A doctor signs up at `/doctor/register` with the professional invite code (`DOCTOR_INVITE_CODE` in `backend/.env`, default `DOCTOR-2026`).
2. After examining a patient, the doctor uses the 4-step wizard (`/doctor/new`): patient identity and interests →
   diagnosis + private clinical notes → assessment of 8 social situations → starting level (1-3, suggested from the assessment) and a generated password.
3. The doctor gives the patient their email + password. The patient signs in at `/login`; there is no patient self-sign-up.
4. From the patient's page the doctor follows progress (XP, simulations, stress trend, feedback), changes the level, edits notes and resets the password.

Clinical data is only returned by `/api/doctor/*` to the patient's own doctor — never to the patient's contacts, and never used for matching.

## Free AI providers (configure in `backend/.env`)

| Need | Provider | Model (env var) | Fallback |
|---|---|---|---|
| Chat (Sage, simulations, feedback, coach, insights, icebreakers) | **Groq** (`LLM_PROVIDER=groq`) | `openai/gpt-oss-120b` (`GROQ_MODEL`; Llama 3.3 was retired) | mock |
| | OpenRouter (`LLM_PROVIDER=openrouter`) | `meta-llama/llama-3.3-70b-instruct:free` | mock |
| | Google Gemini (`LLM_PROVIDER=gemini`) | `gemini-2.5-flash` | mock |
| Speech-to-text | **Groq Whisper** (`STT_PROVIDER=groq`) | `whisper-large-v3-turbo` | browser `SpeechRecognition` (Chrome/Edge) |
| Text-to-speech | **Groq Orpheus** (`TTS_PROVIDER=groq`) | `canopylabs/orpheus-v1-english`, voices hannah/diana/autumn/daniel/austin/troy | browser `speechSynthesis` |

One free Groq key (https://console.groq.com/keys) enables all three. All providers are
OpenAI-compatible, so adding another one is a few lines in `backend/src/lib/ai/llm.ts`.
API keys stay on the backend only and are never sent to the browser.

## Real-world suggestions (optional keys)

| Source | Env var | Free key | Without it |
|---|---|---|---|
| Films now in cinemas | `TMDB_API_KEY` | https://www.themoviedb.org/settings/api | activity ideas + search link |
| Events by city and interest | `TICKETMASTER_API_KEY` | https://developer.ticketmaster.com | activity ideas + search link |

The patient's city/country are set by the doctor (or `DEFAULT_CITY` / `DEFAULT_COUNTRY`). The AI only ranks real items, it never invents listings.

## Database: JSON or Supabase

- Default: `backend/data/db.json` (no setup).
- Supabase (recommended): run `backend/supabase/schema.sql` in the SQL editor, then set `DATABASE_URL`
  in `backend/.env` to the **Session pooler** connection string
  (Project Settings > Database), e.g. `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`.
  The backend connects to Postgres directly with `pg` (`backend/src/lib/db/postgres.ts`).
- Alternative: `SUPABASE_URL` + a secret key (`sb_secret_...`) in `SUPABASE_SERVICE_ROLE_KEY` (supabase-js).
  The publishable key cannot be used for data: every table has RLS on with no public policy, so it would
  also be unsafe to open them (password hashes, clinical notes).
- Priority: `DATABASE_URL` > Supabase secret key > JSON. `/api/health` shows which one is used (`db`).

## Features

| Feature | Where |
|---|---|
| Doctor space: create patients, diagnosis, assessment, set level, follow-up | `frontend/src/screens/doctor/*`, `backend/src/app/api/doctor/*` |
| **Sage chatbot** with voice input (STT) and spoken replies (TTS) | `screens/app/Sage.tsx`, `api/ai/chat`, `api/ai/stt`, `api/ai/tts` |
| **Meeting simulation**: interview, presentation, debate, small talk, group discussion (2 AI voices) + AI feedback on clarity/structure/relevance | `screens/app/Simulation.tsx`, `api/simulation/*` |
| **Calm coach / stress detection** from eyes, mouth, brow, shoulders, posture and fidgeting | `frontend/src/stress/*`, `backend/src/lib/stress.ts`, `api/stress/*` |
| **Daily challenges, XP, badges, streaks, 3 levels** | `backend/src/lib/gamification.ts`, `screens/app/Challenges.tsx`, `Progress.tsx` |
| **Community rooms** (real-time WebSockets), scoped to the user's level | `backend/src/lib/realtime.ts`, `screens/app/Community.tsx` |
| **Matching + 1:1 real-time chat**, same level only | `backend/src/lib/matching.ts`, `screens/app/Match.tsx`, `DirectChat.tsx` |
| **Practice coach agent**: picks the next exercise and topic from interests, past feedback and stress (Home) | `backend/src/lib/ai/agents.ts`, `api/ai/coach` |
| **Insights agent**: journey summary for the patient (Progress) and for the doctor (patient page) | `api/progress/insights`, `api/doctor/patients/[id]/insights` |
| **Icebreaker agent**: first-message ideas from shared interests (1:1 chat) | `api/match/[id]/icebreakers` |
| **Sage RAG + memory**: knowledge base (24 notes, BM25), profile, last simulation, summaries of saved chats | `backend/src/lib/ai/knowledge.ts`, `sage.ts`, `api/ai/chat/*` |
| **Speech metrics**: words, pace (words/min), fillers, examples, per-answer feedback; pace/fillers feed the stress score | `backend/src/lib/ai/speech-metrics.ts`, `simulation.ts` |
| **Outings**: films in cinemas (TMDB), events (Ticketmaster), activity ideas; social step by level; check-ins | `backend/src/lib/society.ts`, `api/society/*`, `screens/app/Outings.tsx` |
| **Level 3 community events**: create / join / cancel, capacity, real-time group chat for participants | `backend/src/lib/events.ts`, `api/events/*`, `screens/app/Events.tsx` |

### How stress detection works

1. The browser runs MediaPipe Face Landmarker (blendshapes) and Pose Landmarker on the webcam, 5×/s.
   Only numbers are extracted (blink, squint, brow, lip press, shoulder height/tilt, head drop, motion) — video never leaves the device.
2. The first 8 s calibrate a **personal neutral baseline** (`POST /api/stress/calibrate`, mean + std per feature).
3. Every 3 s the last window is scored by the backend (`POST /api/stress/analyze`): z-score of each
   feature against the baseline in the "tense" direction, weighted and mapped to 0–100.
4. Above `STRESS_THRESHOLD` (default 60), the AI coach pauses the meeting, shows a breathing
   exercise and says a tip tailored to the main signal (e.g. "let your shoulders drop…").
5. At the end, the timeline and average are saved (`stress_sessions`) and shown on the progress page.
   It is a wellbeing nudge, not a medical measurement.

### Level rules (enforced on the server)

- The doctor sets the patient's level (`assigned_level`). XP can also unlock higher levels (L2 = 300, L3 = 800); moving up is then the patient's choice (`POST /api/progress/level`).
- Community rooms: a user can only join/post in rooms of their current level.
- Matching opens at Level 2; suggestions, requests and DMs require **both users at the same level**.
  If one moves to another level, the chat pauses until they are at the same level again.
