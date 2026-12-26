import 'server-only';
import type { IEmailSender } from '../../application/ports/email.port';
import type { EmailSuppressionPort } from '../../application/ports/email-suppression.port';
import { buildExecutiveEmail, escapeEmailHtml } from './email-templates';

interface ResendConfig {
  apiKey: string;
  fromAddress: string;
  suppression: EmailSuppressionPort;
  timeoutMs?: number;
}

export function createResendEmailAdapter(config: ResendConfig): IEmailSender {
  return {
    async send(message) {
      if (message.signal?.aborted) throw new Error('Email job deadline elapsed');
      if (message.category !== 'transactional' && await config.suppression.isSuppressed(message.to)) return { success: true, messageId: 'suppressed' };
      if (message.signal?.aborted) throw new Error('Email job deadline elapsed');
      if (!message.idempotencyKey) throw new Error('Email dispatch requires an idempotency key');
      const prepared = message.category === 'transactional'
        ? { text: message.bodyText, html: message.bodyHtml ?? `<p>${escapeEmailHtml(message.bodyText).replace(/\n/g, '<br/>')}</p>`, headers: undefined }
        : buildExecutiveEmail(message);
      let response: Response;
      try {
        response = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}`, 'Idempotency-Key': message.idempotencyKey },
          body: JSON.stringify({ from: `BRANDMANIA <${config.fromAddress}>`, to: [message.to], ...(message.replyTo ? { reply_to: message.replyTo } : {}), subject: message.subject, text: prepared.text, html: prepared.html, headers: prepared.headers }),
          signal: AbortSignal.any([AbortSignal.timeout(Math.min(config.timeoutMs ?? 5000, 10000)), ...(message.signal ? [message.signal] : [])]),
        });
      } catch { throw new Error('Resend request failed or timed out'); }
      if (!response.ok) throw new Error(`Resend send failed with status ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !('id' in data) || typeof data.id !== 'string' || !data.id.trim()) throw new Error('Resend response is malformed');
      return { success: true, messageId: data.id };
    },
  };
}
