# RECONNECT AI — Frontend (React + Vite)

Generated from the Figma file "RECONNECT AI — Desktop App", extended with the app screens.
See the root `README.md` for the full setup.

```bash
npm install
npm run fetch-assets   # downloads the SVGs from Figma into public/assets (links expire after 7 days)
npm run dev            # http://localhost:5173 — needs the backend running on :4000
```

- `src/screens/` — onboarding (Figma mockups) + `app/` screens (home, Sage, simulation, challenges, community, connect, progress)
- `src/lib/voice.ts` — TTS / STT (Groq via backend, or browser fallback)
- `src/stress/` — MediaPipe feature extraction and the stress monitor hook
- `src/app/` — auth, toasts, Socket.IO context, app shell
