import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp } from "lucide-react";
import { api } from "../lib/api";
import { useToasts } from "../app/Toasts";
import { Button } from "./Button";
import type { Challenge, ProgressDelta } from "../lib/types";

/** Shrink a photo to max 1024 px, JPEG ~70 %: keeps uploads small (well under the 1 MB limit). */
export async function compressImage(file: File, max = 1024, quality = 0.7): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Couldn't read this image.")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    let q = quality, out = canvas.toDataURL("image/jpeg", q);
    while (out.length > 1_300_000 && q > 0.3) { q -= 0.15; out = canvas.toDataURL("image/jpeg", q); }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

/** Photo proof form: take or choose a photo, add an optional note, send it to validate the challenge. */
export function ProofUpload({ c, compact = false, onDone }: { c: Challenge; compact?: boolean; onDone?: () => void }) {
  const { progress, toast } = useToasts();
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (f?: File) => {
    if (!f) return;
    try { setImage(await compressImage(f)); } catch (e) { toast((e as Error).message); }
  };
  const send = async () => {
    if (!image) return;
    setBusy(true);
    try {
      const r = await api<{ progress: ProgressDelta }>(`/challenges/${c.id}/proof`, { body: { image, note: note.trim() || undefined } });
      progress(r.progress);
      setImage(null); setNote(""); onDone?.();
    } catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="stack proof">
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {image ? (
        <>
          <img src={image} alt="Your proof" className="proof__preview" />
          {!compact && <textarea className="textarea" rows={2} placeholder="A word about it (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />}
          <div className="row">
            <Button onClick={send} disabled={busy}>{busy ? "Sending…" : "Send proof"}</Button>
            <Button variant="secondary" onClick={() => input.current?.click()} disabled={busy}>Change photo</Button>
          </div>
        </>
      ) : (
        <Button variant={compact ? "secondary" : "soft"} className={compact ? "btn--sm" : ""} onClick={() => input.current?.click()}>
          {compact ? <Camera size={16} /> : <ImageUp size={16} />} {compact ? "Add photo" : "Add a photo as proof"}
        </Button>
      )}
    </div>
  );
}

/** Thumbnail of a sent proof (fetched on demand: images are not in list responses). */
export function ProofImage({ id, className = "proof__thumb" }: { id: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { api<{ proof: { image: string } }>(`/proofs/${id}`).then((r) => setSrc(r.proof.image)).catch(() => null); }, [id]);
  return src ? <a href={src} target="_blank" rel="noreferrer"><img src={src} alt="Proof" className={className} /></a> : <div className={`${className} proof__loading`} />;
}
