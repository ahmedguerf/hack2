import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "./api";
import { useAuth } from "../app/AuthContext";

/* ---------------- Text-to-speech ---------------- */
// Backend TTS (Groq Orpheus) when configured; otherwise the browser's speechSynthesis.
let currentAudio: HTMLAudioElement | null = null;

const BROWSER_VOICE_HINT: Record<string, RegExp> = {
  hannah: /female|samantha|zira|jenny|aria|google us english/i, diana: /female|zira|susan|hazel/i, autumn: /female|libby|sonia/i,
  daniel: /male|david|daniel|guy|google uk english male/i, austin: /male|mark|guy/i, troy: /male|david|ryan/i,
};

function browserSpeak(text: string, voice?: string, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
    const hint = voice ? BROWSER_VOICE_HINT[voice] : undefined;
    u.voice = (hint && voices.find((v) => hint.test(v.name))) || voices[0] || null;
    u.rate = rate;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  currentAudio?.pause(); currentAudio = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

export async function speak(text: string, opts: { voice?: string; useServer?: boolean; rate?: number } = {}): Promise<void> {
  stopSpeaking();
  if (opts.useServer) {
    try {
      const res = await request("/ai/tts", { body: { text, voice: opts.voice } });
      if (res.status === 200) {
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        currentAudio = audio;
        await new Promise<void>((resolve) => {
          audio.onended = audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
          audio.play().catch(() => resolve());
        });
        return;
      }
    } catch { /* fall back to the browser */ }
  }
  await browserSpeak(text, opts.voice, opts.rate);
}

export function useSpeaker() {
  const { config } = useAuth();
  const [speaking, setSpeaking] = useState(false);
  const say = useCallback(async (text: string, voice?: string, rate?: number) => {
    setSpeaking(true);
    try { await speak(text, { voice, rate, useServer: config?.tts === "groq" }); } finally { setSpeaking(false); }
  }, [config?.tts]);
  useEffect(() => () => stopSpeaking(), []);
  return { say, speaking, stop: () => { stopSpeaking(); setSpeaking(false); } };
}

/* ---------------- Speech-to-text ---------------- */
// Backend STT (Groq Whisper) when configured: record with MediaRecorder and upload.
// Otherwise: the browser's Web Speech API (Chrome / Edge).
type SR = any;
const SpeechRecognitionImpl: SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export function useListener(lang = "en-US") {
  const { config } = useAuth();
  const server = config?.stt === "groq";
  const supported = server ? !!navigator.mediaDevices?.getUserMedia && "MediaRecorder" in window : !!SpeechRecognitionImpl;
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [busy, setBusy] = useState(false);
  const rec = useRef<{ stop: () => Promise<string> } | null>(null);

  const start = useCallback(async () => {
    if (rec.current) return;
    setInterim("");
    if (server) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.start();
      rec.current = {
        stop: () => new Promise<string>((resolve) => {
          mr.onstop = async () => {
            stream.getTracks().forEach((t) => t.stop());
            const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
            if (blob.size < 2000) return resolve("");
            const form = new FormData();
            form.append("audio", blob, "speech.webm");
            form.append("language", lang.slice(0, 2));
            setBusy(true);
            try { resolve((await (await request("/ai/stt", { form })).json()).text ?? ""); }
            catch { resolve(""); } finally { setBusy(false); }
          };
          mr.stop();
        }),
      };
    } else {
      if (!SpeechRecognitionImpl) throw new Error("Speech recognition isn't supported in this browser. Try Chrome or Edge, or type instead.");
      const r = new SpeechRecognitionImpl();
      r.lang = lang; r.continuous = true; r.interimResults = true;
      let finalText = "";
      let done: ((s: string) => void) | null = null;
      r.onresult = (e: any) => {
        let live = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript + " ";
          else live += e.results[i][0].transcript;
        }
        setInterim((finalText + live).trim());
      };
      r.onend = () => done?.(finalText.trim());
      r.onerror = () => done?.(finalText.trim());
      r.start();
      rec.current = { stop: () => new Promise<string>((resolve) => { done = resolve; r.stop(); }) };
    }
    setListening(true);
  }, [server, lang]);

  const stop = useCallback(async () => {
    const r = rec.current;
    rec.current = null;
    setListening(false);
    const text = r ? await r.stop() : "";
    setInterim("");
    return text;
  }, []);

  return { start, stop, listening, interim, busy, supported, mode: server ? "groq" : "browser" };
}
