export type User = {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
};

export type MicrosoftAccountSummary = {
  id: string;
  email: string;
  displayName: string | null;
  graphSubscriptionId: string | null;
  graphSubscriptionExpiry: string | null;
  pollingEnabled: boolean;
  webhookFailureCount: number;
  lastPollAt: string | null;
  createdAt: string;
  webhookActive: boolean;
};

export type ListedMessage = {
  id: string;
  subject: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  receivedDateTime?: string;
  bodyPreview?: string;
  isRead?: boolean;
};

export type MessageDetail = ListedMessage & {
  body?: { contentType?: string; content?: string };
  toRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>;
};
