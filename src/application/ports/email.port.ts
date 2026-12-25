export interface EmailMessage {
  to: string;
  replyTo?: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  category?: 'commercial' | 'transactional';
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface IEmailSender {
  send(message: EmailMessage): Promise<{ success: boolean; messageId: string }>;
}
