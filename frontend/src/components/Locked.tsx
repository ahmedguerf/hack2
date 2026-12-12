import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { FEATURE_LEVEL, type Feature } from "../lib/access";

const TEXT: Record<Feature, { title: string; text: string }> = {
  community: { title: "Community opens at Level 2", text: "Rooms where you chat with other people on the same path. Keep practising with Sage and the simulations first." },
  connect: { title: "Connect opens at Level 2", text: "Matching connects you with people at Level 2 and 3 who share your interests, then you can message them." },
  outings: { title: "Outings open at Level 2", text: "Films, events and activities around your interests, to bring your progress into real life." },
  events: { title: "Community events open at Level 3", text: "Join and host small group activities with other members." },
};

/** Shown instead of a feature the patient's level doesn't open yet. */
export function Locked({ feature }: { feature: Feature }) {
  const t = TEXT[feature];
  return (
    <div className="card" style={{ alignItems: "center", textAlign: "center", padding: 48 }}>
      <span className="tile tile--ink"><Lock size={20} /></span>
      <h1 className="page-title">{t.title}</h1>
      <p className="page-sub" style={{ maxWidth: 520 }}>{t.text} Once you've unlocked Level {FEATURE_LEVEL[feature]} you can move up whenever you feel ready, from Progress.</p>
      <Link className="btn btn--primary" to="/app/challenges">See today's challenges</Link>
    </div>
  );
}
