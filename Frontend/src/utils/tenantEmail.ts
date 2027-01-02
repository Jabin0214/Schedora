import dayjs from 'dayjs';
import { InspectionType } from '../types/api';
import type { CombinedTask, TenantContact } from '../types/api';

/** Types added on the Config page are not listed here and are called a visit. */
const visitNames: Partial<Record<number, string>> = {
  [InspectionType.MoveIn]: 'move-in inspection',
  [InspectionType.MoveOut]: 'move-out inspection',
  [InspectionType.Routine]: 'routine inspection',
};

/** Tenant email addresses without repeats. One contact may hold several addresses. */
export function getTenantEmails(contacts: Pick<TenantContact, 'email'>[]): string[] {
  const byKey = new Map<string, string>();
  contacts
    .flatMap(contact => (contact.email ?? '').split(/[\s,;]+/))
    .filter(email => /^[^@]+@[^@]+$/.test(email))
    .forEach(email => {
      const key = email.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, email);
    });
  return Array.from(byKey.values());
}

/**
 * Writes the email that arranges a task with the tenant. It confirms a time that is still ahead,
 * and otherwise asks which times suit. The task notes are internal and are never included.
 */
export function buildTenantEmail(
  task: Pick<CombinedTask, 'propertyAddress' | 'scheduledAt' | 'type'>,
  now: Date = new Date(),
): { subject: string; body: string } {
  const visit = (task.type != null && visitNames[task.type]) || 'visit';
  const address = task.propertyAddress?.trim() || 'your property';
  const time = task.scheduledAt ? dayjs(task.scheduledAt) : null;

  // Midnight means that only the day is agreed.
  const isDayOnly = time != null && time.isSame(time.startOf('day')) && !time.isBefore(now, 'day');
  const request = isDayOnly
    ? [
        `We would like to carry out a ${visit} at ${address} on ${time.format('dddd D MMMM YYYY')}.`,
        'Please reply with a time that suits you on that day. If the day does not suit you, please suggest another one.',
      ]
    : time?.isAfter(now)
    ? [
        `We would like to carry out a ${visit} at ${address} on ${time.format('dddd D MMMM YYYY')} at ${time.format('h:mm a')}.`,
        'Please reply to let us know if this time suits you. If it does not, please suggest another time.',
      ]
    : [
        `We would like to arrange a ${visit} at ${address}.`,
        'Please reply with a few days and times that suit you.',
      ];

  return {
    subject: `${visit.charAt(0).toUpperCase()}${visit.slice(1)}: ${address}`,
    body: ['Hello,', ...request, 'Kind regards'].join('\n\n'),
  };
}

/** Link that starts an empty email; null when the text holds no address. */
export function buildEmailLink(text: string): string | null {
  const emails = getTenantEmails([{ email: text }]);
  return emails.length > 0 ? `mailto:${emails.map(email => encodeURIComponent(email).replace('%40', '@')).join(',')}` : null;
}

/** Link that opens the email, ready to check and send, in the user's own email app. */
export function buildMailtoLink(emails: string[], subject: string, body: string): string {
  const to = emails.map(email => encodeURIComponent(email).replace('%40', '@')).join(',');
  const lines = body.replace(/\r?\n/g, '\r\n');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines)}`;
}
