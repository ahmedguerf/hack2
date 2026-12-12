import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { BADGES, LEVELS, userUnlockedLevel } from "@/lib/gamification";

export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const [badges, completions, practice, stress] = await Promise.all([
    db.listBadges(me.id), db.listCompletions(me.id), db.listPracticeSessions(me.id), db.listStressSessions(me.id),
  ]);
  const owned = new Map(badges.map((b) => [b.badge_id, b.created_at]));
  const unlocked = userUnlockedLevel(me);
  const next = LEVELS.find((l) => l.level === unlocked + 1) ?? null;
  return json({
    xp: me.xp, level: me.level, assignedLevel: me.assigned_level ?? 1, unlockedLevel: unlocked, streak: me.streak,
    levels: LEVELS, nextLevel: next, xpToNext: next ? next.minXp - me.xp : 0,
    badges: BADGES.map((b) => ({ ...b, earned: owned.has(b.id), earned_at: owned.get(b.id) ?? null })),
    stats: {
      challengesCompleted: completions.length,
      simulations: practice.filter((p) => p.kind === "meeting").length,
      chats: practice.filter((p) => p.kind === "chat").length,
      avgStress: stress.length ? Math.round(stress.reduce((a, s) => a + s.avg_score, 0) / stress.length) : null,
    },
    recentSessions: practice.slice(0, 8).map(({ transcript: _t, ...p }) => p),
    stressTrend: stress.slice(0, 15).reverse().map((s) => ({ date: s.created_at, avg: s.avg_score, peak: s.peak_score, scenario: s.scenario })),
  });
});
