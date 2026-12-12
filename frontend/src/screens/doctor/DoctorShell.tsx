import { NavLink, Outlet } from "react-router-dom";
import { LogOut, Stethoscope, UserPlus, Users } from "lucide-react";
import { Logo } from "../../components/Logo";
import { useAuth } from "../../app/AuthContext";

export default function DoctorShell() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="shell">
      <aside className="side">
        <Logo />
        <nav className="side__nav">
          <NavLink to="/doctor" end className="side__link"><Users size={18} /> My patients</NavLink>
          <NavLink to="/doctor/new" className="side__link"><UserPlus size={18} /> New patient</NavLink>
        </nav>
        <div className="side__spacer" />
        <div className="side__me">
          <span className="avatar"><Stethoscope size={16} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="side__me-name">{user.display_name}</p>
            <p className="side__me-sub">Doctor space</p>
          </div>
          <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}
