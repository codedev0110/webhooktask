import { useState } from "react";
import { http } from "../api/http";

type Props = {
  accountId: string | undefined;
  onClose: () => void;
  onSent: () => void;
};

export function ComposeMail({ accountId, onClose, onSent }: Props) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!accountId) return;
    const recipients = to
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!recipients.length || !subject.trim()) {
      setError("To and subject are required");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const html = `<p>${body.replace(/</g, "&lt;").replace(/\n/g, "</p><p>")}</p>`;
      await http.post(`/api/v1/accounts/${accountId}/send`, {
        subject,
        bodyHtml: html,
        to: recipients,
      });
      onSent();
      onClose();
    } catch {
      setError("Send failed");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal card">
        <h3>New email</h3>
        <label>
          To
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@company.com" />
        </label>
        <label>
          Subject
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label>
          Body
          <textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={() => void send()} disabled={sending}>
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}
