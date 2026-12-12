import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { Pill } from "../../components/Pill";
import { LEVEL_INFO } from "../../lib/profile";

type Row = { id: string; display_name: string; email: string; level: 1 | 2 | 3; xp: number; streak: number; last_active_date: string | null; created_at: string; stats: { simulations: number; avgPosture: number | null; avgVoice: number | null } };

export default function Patients() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => { api<{ patients: Row[] }>("/doctor/patients").then((r) => setRows(r.patients)); }, []);
  const list = rows?.filter((r) => `${r.display_name} ${r.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Doctor space</p>
          <h1 className="page-title">My patients</h1>
          <p className="page-sub">Create accounts after examination, set each patient's level and follow their practice.</p>
        </div>
        <Link to="/doctor/new" className="btn btn--primary"><UserPlus size={16} /> New patient</Link>
      </div>
      <div className="card">
        <input className="input" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        {rows && rows.length === 0 && <p className="muted">No patients yet. Create the first account after an appointment.</p>}
        <table className="table">
          {!!list?.length && (
            <thead><tr><th>Patient</th><th>Level</th><th>XP</th><th>Streak</th><th>Simulations</th><th>Posture · voice</th><th>Last active</th></tr></thead>
          )}
          <tbody>
            {list?.map((r) => (
              <tr key={r.id}>
                <td><Link to={`/doctor/patients/${r.id}`} className="row" style={{ color: "inherit", textDecoration: "none" }}>
                  <span className="avatar">{r.display_name[0]?.toUpperCase()}</span>
                  <span><b>{r.display_name}</b><br /><span className="muted">{r.email}</span></span>
                </Link></td>
                <td><Pill tone="soft">{r.level} · {LEVEL_INFO[r.level].name}</Pill></td>
                <td>{r.xp}</td>
                <td>{r.streak}</td>
                <td>{r.stats.simulations}</td>
                <td>{r.stats.avgPosture ?? "—"} · {r.stats.avgVoice ?? "—"}</td>
                <td className="muted">{r.last_active_date ?? "never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
