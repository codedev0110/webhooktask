import { Link } from "react-router-dom";
import { apiUrl } from "../api/http";

export function LoginPage() {
  const connectUrl = apiUrl("/omnichannel/emails/microsoft/connect");

  return (
    <div className="auth-shell">
      <div className="card">
        <p className="eyebrow">Email Management</p>
        <h1>Connect Microsoft Outlook</h1>
        <p className="muted">
          Delegated OAuth connects your mailbox securely. Tokens never leave the server unencrypted.
        </p>
        <a className="btn primary" href={connectUrl}>
          Connect Outlook
        </a>
        <p className="fineprint muted">
          In Azure App Registration, add redirect URI <code>http://localhost:3000/omnichannel/emails/microsoft/callback</code>{" "}
          (same as <code>MICROSOFT_REDIRECT_URI</code> on the API).
        </p>
        <Link className="link" to="/app">
          Already connected — open inbox
        </Link>
      </div>
    </div>
  );
}
