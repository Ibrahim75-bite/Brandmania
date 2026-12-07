import crypto from 'crypto';
import type { IEmailSender } from '../../application/ports/email.port';
import type { EmailSuppressionPort } from '../../application/ports/email-suppression.port';

export function createLogEmailAdapter(suppression?: EmailSuppressionPort): IEmailSender {
  return {
    async send(message) {
      if (message.signal?.aborted) throw new Error('Email job deadline elapsed');
      if (message.category !== 'transactional' && await suppression?.isSuppressed(message.to)) return { success: true, messageId: 'suppressed' };
      if (message.signal?.aborted) throw new Error('Email job deadline elapsed');
      const messageId = `log_${crypto.randomUUID()}`;
      console.log(JSON.stringify({ level: 'info', message: 'Local email dispatch recorded', messageId }));
      return { success: true, messageId };
    },
  };
}
