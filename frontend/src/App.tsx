import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";
import Welcome from "./screens/Welcome";
import Login from "./screens/Login";
import Journey from "./screens/Journey";
import AppShell from "./app/AppShell";
import { AuthProvider, useAuth } from "./app/AuthContext";
import { ToastProvider } from "./app/Toasts";
import { SocketProvider } from "./app/SocketContext";
import Home from "./screens/app/Home";
import Sage from "./screens/app/Sage";
import Simulation from "./screens/app/Simulation";
import Challenges from "./screens/app/Challenges";
import Community from "./screens/app/Community";
import Match from "./screens/app/Match";
import DirectChat from "./screens/app/DirectChat";
import Progress from "./screens/app/Progress";
import Outings from "./screens/app/Outings";
import Events, { EventDetail } from "./screens/app/Events";
import DoctorRegister from "./screens/doctor/DoctorRegister";
import DoctorShell from "./screens/doctor/DoctorShell";
import Patients from "./screens/doctor/Patients";
import NewPatient from "./screens/doctor/NewPatient";
import PatientDetail from "./screens/doctor/PatientDetail";
import type { Role } from "./lib/types";
import "./styles/app.css";

const home = (role?: Role) => (role === "doctor" ? "/doctor" : "/app");

/** Requires a signed-in user with the given role; sends everyone else to the right place. */
function Protected({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={home(user.role)} replace />;
  return <>{children}</>;
}

function WelcomeRoute() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  if (loading) return null;
  if (user) return <Navigate to={home(user.role)} replace />;
  return <Welcome onSignIn={() => nav("/login")} onDoctor={() => nav("/doctor/register")} />;
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <Routes>
              <Route path="/" element={<WelcomeRoute />} />
              <Route path="/login" element={<Login />} />
              <Route path="/doctor/register" element={<DoctorRegister />} />

              {/* Doctor space: create patients, set their level, follow progress */}
              <Route path="/doctor" element={<Protected role="doctor"><DoctorShell /></Protected>}>
                <Route index element={<Patients />} />
                <Route path="patients/:id" element={<PatientDetail />} />
              </Route>
              <Route path="/doctor/new" element={<Protected role="doctor"><NewPatient /></Protected>} />

              {/* Patient app */}
              <Route path="/journey" element={<Protected role="patient"><Journey /></Protected>} />
              <Route path="/app" element={<Protected role="patient"><AppShell /></Protected>}>
                <Route index element={<Home />} />
                <Route path="sage" element={<Sage />} />
                <Route path="simulate" element={<Simulation />} />
                <Route path="challenges" element={<Challenges />} />
                <Route path="community" element={<Community />} />
                <Route path="match" element={<Match />} />
                <Route path="match/:id" element={<DirectChat />} />
                <Route path="progress" element={<Progress />} />
                <Route path="outings" element={<Outings />} />
                <Route path="events" element={<Events />} />
                <Route path="events/:id" element={<EventDetail />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
