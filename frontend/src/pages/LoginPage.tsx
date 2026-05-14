import { Link } from "react-router-dom";

export function LoginPage() {
  const handleConnectOutlook = async () => {
    try {
      const response = await fetch("http://localhost:3000/api/auth/microsoft");
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (error) {
      console.error("Failed to get Microsoft OAuth URL:", error);
    }
  };

  return (
    <div className="auth-shell">
      <div className="card">
        <p className="eyebrow">Email Management</p>
        <h1>Connect Microsoft Outlook</h1>
        <p className="muted">
          Delegated OAuth connects your mailbox securely. Tokens never leave the server unencrypted.
        </p>
        <button className="btn primary" onClick={handleConnectOutlook}>
          Connect Outlook
        </button>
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
