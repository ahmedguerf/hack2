import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Award, CheckCircle2, Info, Sparkles } from "lucide-react";
import type { ProgressDelta } from "../lib/types";

type Toast = { id: number; kind: "info" | "xp" | "badge" | "challenge"; text: string };
const Ctx = createContext<{ toast(text: string, kind?: Toast["kind"]): void; progress(p?: ProgressDelta | null): void }>(null!);
export const useToasts = () => useContext(Ctx);

let seq = 0;
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = ++seq;
    setItems((x) => [...x, { id, kind, text }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 5000);
  }, []);
  const progress = useCallback((p?: ProgressDelta | null) => {
    if (!p) return;
    p.completed?.forEach((c) => toast(`Challenge complete: ${c.title} (+${c.xp} XP)`, "challenge"));
    p.awaiting?.forEach((c) => toast(`Challenge done: ${c.title}. Add a photo in Challenges to validate it (+${c.xp} XP)`, "challenge"));
    p.newBadges?.forEach((b) => toast(`New badge unlocked: ${b.title}`, "badge"));
    if (p.xpGained && !p.completed?.length) toast(`+${p.xpGained} XP`, "xp");
    window.dispatchEvent(new Event("reconnect:progress"));
  }, [toast]);
  const icon = { info: <Info size={18} />, xp: <Sparkles size={18} />, badge: <Award size={18} />, challenge: <CheckCircle2 size={18} /> };
  return (
    <Ctx.Provider value={{ toast, progress }}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast toast--${t.kind}`}>{icon[t.kind]}<span>{t.text}</span></div>)}
      </div>
    </Ctx.Provider>
  );
}
