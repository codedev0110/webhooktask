import { useState } from "react";
import { http } from "../api/http";
import type { MessageDetail } from "../api/types";

type Props = {
  detail: MessageDetail | null;
  loading: boolean;
  accountId?: string;
  messageId?: string;
  onSent: () => void;
};

export function MessageDetailPane({
  detail,
  loading,
  accountId,
  messageId,
  onSent,
}: Props) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const sendReply = async () => {
    if (!accountId || !messageId || !replyBody.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      const html = `<p>${replyBody.replace(/</g, "&lt;").replace(/\n/g, "</p><p>")}</p>`;
      await http.post(`/api/v1/accounts/${accountId}/messages/${messageId}/reply`, {
        commentHtml: html,
        replyAll: false,
      });
      setReplyOpen(false);
      setReplyBody("");
      onSent();
    } catch (e: unknown) {
      setSendError("Could not send reply");
    } finally {
      setSending(false);
    }
  };

  if (!accountId) {
    return (
      <section className="detail-pane empty">
        <p className="muted">Select a mailbox to read mail.</p>
      </section>
    );
  }

  if (!messageId) {
    return (
      <section className="detail-pane empty">
        <p className="muted">Select a message from the list.</p>
      </section>
    );
  }

  if (loading || !detail) {
    return (
      <section className="detail-pane">
        <p className="muted">Opening message…</p>
      </section>
    );
  }

  const bodyHtml =
    detail.body?.contentType?.toLowerCase() === "html"
      ? detail.body.content ?? ""
      : `<pre>${detail.body?.content ?? ""}</pre>`;

  return (
    <section className="detail-pane">
      <div className="detail-head">
        <h2>{detail.subject || "(no subject)"}</h2>
        <p className="muted small">
          From {detail.from?.emailAddress?.address} ·{" "}
          {detail.receivedDateTime ? new Date(detail.receivedDateTime).toLocaleString() : ""}
        </p>
        <div className="detail-actions">
          <button type="button" className="btn secondary" onClick={() => setReplyOpen((v) => !v)}>
            Reply
          </button>
        </div>
      </div>

      {replyOpen && (
        <div className="reply-box">
          <textarea
            rows={6}
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            placeholder="Write your reply…"
          />
          {sendError && <p className="error-text">{sendError}</p>}
          <div className="reply-actions">
            <button type="button" className="btn ghost" onClick={() => setReplyOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn primary" onClick={() => void sendReply()} disabled={sending}>
              {sending ? "Sending…" : "Send reply"}
            </button>
          </div>
        </div>
      )}

      <article className="detail-body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
    </section>
  );
}
