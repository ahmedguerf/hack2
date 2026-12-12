import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";
import { transcribe } from "@/lib/ai/speech";

/** multipart/form-data: audio=<file>, language? -> { text, provider } */
export const POST = route(async (req: Request) => {
  await requireUser(req);
  const form = await req.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob)) throw new HttpError(400, "Missing audio file");
  if (audio.size > 24 * 1024 * 1024) throw new HttpError(413, "Audio too large (max 24 MB)");
  const text = await transcribe(audio, (audio as File).name || "speech.webm", (form.get("language") as string) || undefined);
  if (text === null) return json({ text: "", provider: "browser" });
  return json({ text, provider: "groq" });
});
