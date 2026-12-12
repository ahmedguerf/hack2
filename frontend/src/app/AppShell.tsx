import { NavLink, Outlet } from "react-router-dom";
import { Award, Bot, CalendarDays, Home, ListChecks, LogOut, Lock, MapPin, MessagesSquare, Users, Video } from "lucide-react";
import { Logo } from "../components/Logo";
import { useAuth } from "./AuthContext";

const LINKS = [
  { to: "/app", label: "Home", icon: Home, end: true },
  { to: "/app/sage", label: "Talk with Sage", icon: Bot },
  { to: "/app/simulate", label: "Meeting simulation", icon: Video },
  { to: "/app/challenges", label: "Daily challenges", icon: ListChecks },
  { to: "/app/community", label: "Community", icon: MessagesSquare, minLevel: 2 },
  { to: "/app/match", label: "Connect", icon: Users, minLevel: 2 },
  { to: "/app/outings", label: "Outings", icon: MapPin, minLevel: 2 },
  { to: "/app/events", label: "Community events", icon: CalendarDays, minLevel: 3 },
  { to: "/app/progress", label: "Progress & badges", icon: Award },
];

export const LEVEL_NAMES = { 1: "Practice", 2: "Connect", 3: "Community" } as const;

export default function AppShell() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="shell">
      <aside className="side">
        <Logo />
        <nav className="side__nav">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="side__link">
              <l.icon size={18} />
              {l.label}
              {l.minLevel && user.level < l.minLevel && <Lock size={14} className="lock" />}
            </NavLink>
          ))}
        </nav>
        <div className="side__spacer" />
        <div className="side__me">
          <span className="avatar">{user.display_name[0]?.toUpperCase()}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="side__me-name">{user.display_name}</p>
            <p className="side__me-sub">Level {user.level} · {LEVEL_NAMES[user.level]} · {user.xp} XP</p>
          </div>
          <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}
