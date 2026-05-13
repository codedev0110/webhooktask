import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { SESSION_KEY } from "./api/http";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { LoginPage } from "./pages/LoginPage";
import { WorkspacePage } from "./pages/WorkspacePage";

function RequireAuth() {
  const location = useLocation();
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<Navigate to="/app" replace />} />
          <Route path="/app" element={<WorkspacePage />} />
          <Route path="/app/:accountId" element={<WorkspacePage />} />
          <Route path="/app/:accountId/message/:messageId" element={<WorkspacePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
