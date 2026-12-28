import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router";
import { Toaster } from "react-hot-toast";

import { signInUrl } from "./api/auth";
import { useUser } from "./hooks/useUser";
import HomePage from "./pages/HomePage";
import ProblemsPage from "./pages/ProblemsPage";
import ProblemPage from "./pages/ProblemPage";
import DashboardPage from "./pages/DashboardPage";
import SessionPage from "./pages/SessionPage";

function GoToSignIn() {
  useEffect(() => window.location.replace(signInUrl()), []);
  return null;
}

function App() {
  const { user, isPending } = useUser();

  if (isPending) return null;

  return (
    <>
      <Routes>
        <Route path="/" element={user ? <Navigate to="/dashboard" /> : <HomePage />} />
        <Route path="/dashboard" element={user ? <DashboardPage /> : <Navigate to="/" />} />
        <Route path="/problems" element={user ? <ProblemsPage /> : <Navigate to="/" />} />
        <Route path="/problem/:id" element={user ? <ProblemPage /> : <Navigate to="/" />} />
        {/* an invited person signs in first and then comes back to this link */}
        <Route path="/session/:id" element={user ? <SessionPage /> : <GoToSignIn />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster
        containerStyle={{ top: 4 }} // over the navigation bar, not over the page
        toastOptions={{
          duration: 3000,
          style: {
            background: "var(--color-base-100)",
            color: "var(--color-base-content)",
            border: "1px solid var(--color-base-300)",
          },
        }}
      />
    </>
  );
}

export default App;
