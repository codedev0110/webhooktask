import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { http, SESSION_KEY } from "../api/http";
import type {
  ListedMessage,
  MessageDetail,
  MicrosoftAccountSummary,
  User,
} from "../api/types";
import { MessageDetailPane } from "../components/MessageDetail";
import { ComposeMail } from "../components/ComposeMail";

export function WorkspacePage() {
  const navigate = useNavigate();
  const { accountId: routeAccountId, messageId: routeMessageId } = useParams<{
    accountId?: string;
    messageId?: string;
  }>();

  const [user, setUser] = useState<User | null>(null);
  const [accounts, setAccounts] = useState<MicrosoftAccountSummary[]>([]);
  const [bootLoading, setBootLoading] = useState(true);
  const [messages, setMessages] = useState<ListedMessage[]>([]);
  const [nextLink, setNextLink] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [detail, setDetail] = useState<MessageDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);

  const activeAccountId = routeAccountId ?? accounts?.[0]?.id;

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    navigate("/login");
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [meRes, accRes] = await Promise.all([
          http.get<{ user: User }>("/api/v1/me"),
          http.get<{ accounts: MicrosoftAccountSummary[] }>("/api/v1/accounts"),
        ]);
        if (cancelled) return;
        setUser(meRes.data.user);
        setAccounts(accRes.data.accounts ?? []);
      } catch {
        if (!cancelled) logout();
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bootstrap once
  }, []);

  useEffect(() => {
    if (!bootLoading && (accounts ?? []).length > 0 && !routeAccountId) {
      navigate(`/app/${accounts?.[0]?.id}`, { replace: true });
    }
  }, [bootLoading, accounts, routeAccountId, navigate]);

  const fetchMessages = useCallback(async (accId: string, cursor?: string | null) => {
    setListLoading(true);
    setError(null);
    try {
      const res = await http.get<{ messages: ListedMessage[]; nextLink: string | null }>(
        `/api/v1/accounts/${accId}/messages`,
        {
          params: {
            top: 25,
            ...(cursor ? { nextLink: cursor } : {}),
          },
        },
      );
      const messageList = res.data.messages ?? res.data.value ?? [];
      setMessages((prev) => (cursor ? [...prev, ...messageList] : messageList));
      setNextLink(res.data.nextLink ?? (res.data as any)["@odata.nextLink"] ?? null);
    } catch (e: unknown) {
      setError(
        typeof e === "object" && e !== null && "message" in e
          ? String((e as { message?: string }).message)
          : "Failed to load messages",
      );
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeAccountId) return;
    setMessages([]);
    setNextLink(null);
    void fetchMessages(activeAccountId);
  }, [activeAccountId, fetchMessages]);

  useEffect(() => {
    if (!activeAccountId || !routeMessageId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    void http
      .get<MessageDetail>(`/api/v1/accounts/${activeAccountId}/messages/${routeMessageId}`)
      .then((res) => {
        if (!cancelled) setDetail(res.data);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeAccountId, routeMessageId]);

  const selectAccount = (id: string) => {
    navigate(`/app/${id}`);
  };

  const selectMessage = (id: string) => {
    if (!activeAccountId) return;
    navigate(`/app/${activeAccountId}/message/${id}`);
  };

  const loadMore = () => {
    if (!activeAccountId || !nextLink) return;
    void fetchMessages(activeAccountId, nextLink);
  };

  const reloadList = () => {
    if (!activeAccountId) return;
    setMessages([]);
    setNextLink(null);
    void fetchMessages(activeAccountId);
  };

  const refreshAccounts = async () => {
    try {
      const accRes = await http.get<{ accounts: MicrosoftAccountSummary[] }>("/api/v1/accounts");
      setAccounts(accRes.data.accounts ?? []);
    } catch {
      logout();
    }
  };

  const addMailbox = async () => {
    try {
      const response = await http.get<{ url: string }>("/api/auth/microsoft");
      if (response.data.url) {
        window.location.href = response.data.url;
      }
    } catch (e: unknown) {
      console.error("Failed to get Microsoft OAuth URL:", e);
      setError("Failed to connect mailbox");
    }
  };

  if (bootLoading) {
    return (
      <div className="workspace loading">
        <p className="muted">Loading workspace…</p>
      </div>
    );
  }

  return (
    <div className="workspace">
      <header className="topbar">
        <div>
          <strong>Inbox</strong>
          <span className="muted small">{user?.email}</span>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn secondary" onClick={() => setComposeOpen(true)}>
            New mail
          </button>
          <button type="button" className="btn ghost" onClick={() => void refreshAccounts()}>
            Refresh accounts
          </button>
          <button type="button" className="btn ghost" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      <div className="workspace-body">
        <aside className="accounts">
          <p className="eyebrow">Mailboxes</p>
          {(accounts ?? []).length === 0 ? (
            <p className="muted small">No accounts connected.</p>
          ) : (
            <ul>
              {(accounts ?? []).map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className={a.id === activeAccountId ? "acct active" : "acct"}
                    onClick={() => selectAccount(a.id)}
                  >
                    <span className="acct-email">{a.email}</span>
                    <span className="acct-meta">
                      {a.webhookActive ? "Webhook" : "Polling"}
                      {a.pollingEnabled ? " · fallback on" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn secondary small" onClick={() => void addMailbox()}>
            Add mailbox
          </button>
        </aside>

        <section className="list-pane">
          <div className="pane-header">
            <h2>Messages</h2>
            {listLoading && <span className="muted small">Updating…</span>}
          </div>
          {error && <p className="error-banner">{error}</p>}
          <ul className="msg-list">
            {(messages ?? []).map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  className={m.id === routeMessageId ? "msg-row active" : "msg-row"}
                  onClick={() => selectMessage(m.id)}
                >
                  <div className="msg-subject">{m.subject || "(no subject)"}</div>
                  <div className="msg-meta">
                    <span>{m.from?.emailAddress?.name ?? m.from?.emailAddress?.address ?? ""}</span>
                    <time>{m.receivedDateTime ? new Date(m.receivedDateTime).toLocaleString() : ""}</time>
                  </div>
                  <div className="msg-preview">{m.bodyPreview}</div>
                </button>
              </li>
            ))}
          </ul>
          {nextLink && (
            <button type="button" className="btn ghost load-more" onClick={loadMore} disabled={listLoading}>
              Load more
            </button>
          )}
        </section>

        <MessageDetailPane
          detail={detail}
          loading={detailLoading}
          accountId={activeAccountId}
          messageId={routeMessageId}
          onSent={reloadList}
        />
      </div>

      {composeOpen && (
        <ComposeMail
          accountId={activeAccountId}
          onClose={() => setComposeOpen(false)}
          onSent={reloadList}
        />
      )}
    </div>
  );
}
