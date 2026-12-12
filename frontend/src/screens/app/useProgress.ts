import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { Badge, Challenge } from "../../lib/types";
import type { ComposurePoint } from "../../components/ComposureTrend";

export interface ProgressData {
  xp: number; level: 1 | 2 | 3; unlockedLevel: 1 | 2 | 3; streak: number;
  levels: { level: 1 | 2 | 3; name: string; minXp: number; description: string }[];
  nextLevel: { level: number; name: string; minXp: number } | null; xpToNext: number;
  badges: Badge[];
  stats: { challengesCompleted: number; simulations: number; chats: number; avgPosture: number | null; avgVoice: number | null };
  recentSessions: { id: string; kind: string; scenario: string; feedback: any; created_at: string }[];
  composureTrend: ComposurePoint[];
  awaiting?: number;
}

/** Fetches a resource and re-fetches whenever progress changes (challenge done, XP gained...). */
export function useLive<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { if (path) api<T>(path).then(setData).catch((e) => setError(e.message)); }, [path]);
  useEffect(() => {
    load();
    window.addEventListener("reconnect:progress", load);
    return () => window.removeEventListener("reconnect:progress", load);
  }, [load]);
  return { data, error, reload: load };
}

export const useProgress = () => useLive<ProgressData>("/progress");
export const useChallenges = () => useLive<{ date: string; challenges: Challenge[] }>("/challenges");
