import { db } from "./db";
import { publicUser } from "./auth";
import type { User } from "./types";
import { canPeer, PEER_LEVELS } from "./access";

/**
 * Interest- and comfort-based matching between Level 2 and Level 3 patients, never on health information.
 */
export function compatibility(a: User, b: User) {
  const A = new Set(a.interests.map((s) => s.toLowerCase()));
  const shared = b.interests.filter((i) => A.has(i.toLowerCase()));
  const union = new Set([...A, ...b.interests.map((s) => s.toLowerCase())]).size || 1;
  const prefs = a.comm_prefs.filter((p) => b.comm_prefs.includes(p));
  const score =
    0.6 * (shared.length / union) +
    0.2 * (a.language === b.language ? 1 : 0) +
    0.1 * (a.availability === b.availability ? 1 : 0) +
    0.1 * (prefs.length / Math.max(1, Math.max(a.comm_prefs.length, b.comm_prefs.length)));
  return { score: Math.round(score * 100) / 100, shared, prefs };
}

export async function suggestions(me: User) {
  const [lists, mine] = await Promise.all([Promise.all(PEER_LEVELS.map((l) => db.listUsersByLevel(l))), db.listMatches(me.id)]);
  const peers = lists.flat().filter((u) => canPeer(me.level, u.level));
  const taken = new Set(mine.filter((m) => m.status !== "declined").flatMap((m) => [m.user_a, m.user_b]));
  return peers
    .filter((u) => u.id !== me.id && !taken.has(u.id))
    .map((u) => {
      const c = compatibility(me, u);
      const why = c.shared.length
        ? `You both like ${c.shared.slice(0, 3).join(", ")}${me.language === u.language ? ` and speak ${u.language}` : ""}.`
        : `Also on the Connect path${me.language === u.language ? `, speaks ${u.language}` : ""}.`;
      return { user: publicUser(u), score: c.score, shared: c.shared, why };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}
