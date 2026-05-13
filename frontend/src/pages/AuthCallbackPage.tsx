import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SESSION_KEY } from "../api/http";

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const session = params.get("session");
    const err = params.get("error");
    if (err) {
      setError(err);
      return;
    }
    if (session) {
      localStorage.setItem(SESSION_KEY, session);
      navigate("/app", { replace: true });
      return;
    }
    setError("missing_session");
  }, [params, navigate]);

  if (error) {
    return (
      <div className="auth-shell">
        <div className="card">
          <h1>Sign-in issue</h1>
          <p className="muted">Code: {error}</p>
          <a className="btn" href="/login">
            Back to login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <div className="card">
        <p className="muted">Finalizing session…</p>
      </div>
    </div>
  );
}
