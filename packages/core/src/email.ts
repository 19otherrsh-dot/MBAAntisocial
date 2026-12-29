import { Resend } from 'resend';
import { APPS, CURRENT_APP } from './apps';
import { HEX_COLOUR, shadesOf } from './branding/palette';
import { env } from './env';
import type { AppId } from './models/Institute';

/**
 * Transactional email.
 *
 * One function, so every message leaves through the same door. When no
 * provider is configured the message is not silently dropped: in development
 * it is printed to the server log, link and all, so the verification and reset
 * flows can be exercised on a laptop with no email account.
 */
export interface OutgoingEmail {
  /** The app it is about, when that is not the one sending it. */
  app?: AppId;
  to: string;
  subject: string;
  /** Plain text. A blank line starts a new paragraph. */
  intro: string;
  /** Headed lists between the lead and the button, e.g. the weekly digest. */
  sections?: Array<{ heading: string; lines: string[] }>;
  action?: { label: string; url: string };
  /** Plain-text footnote, e.g. how long the link lasts. */
  footnote: string;
  /** A quieter link under the footnote, e.g. to unsubscribe. */
  footerLink?: { label: string; url: string };
  /** Whose email it is, when it is a college's rather than the app's. */
  from?: { name: string; colour?: string; replyTo?: string };
  headers?: Record<string, string>;
  /** Files to attach, e.g. a calendar invite. */
  attachments?: Array<{ filename: string; content: string; contentType: string }>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderEmail(message: OutgoingEmail): { html: string; text: string } {
  const sections = message.sections ?? [];
  const sectionText = sections.map(({ heading, lines }) => `${heading}\n${lines.map((line) => `- ${line}`).join('\n')}\n\n`).join('');
  const sectionHtml = sections
    .map(
      ({ heading, lines }) =>
        `<p style="margin:0 0 6px;font-weight:600;font-size:15px">${escapeHtml(heading)}</p>
    <ul style="margin:0 0 24px;padding-left:20px;font-size:15px;line-height:1.55">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
    `
    )
    .join('');
  const { action, footerLink, from } = message;
  const paragraphs = message.intro.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  const colour = from?.colour && HEX_COLOUR.test(from.colour) ? shadesOf(from.colour).light.accent : '#5b47f5';
  const text = [
    paragraphs.join('\n\n') + (sectionText ? `\n\n${sectionText.trimEnd()}` : ''),
    ...(action ? [`${action.label}: ${action.url}`] : []),
    message.footnote,
    ...(footerLink ? [`${footerLink.label}: ${footerLink.url}`] : []),
  ].join('\n\n');
  const html = `<!doctype html>
<html><body style="margin:0;padding:32px 16px;background:#f6f5f1;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1c1b19">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e4e1d8;border-radius:14px;padding:28px">
    <p style="margin:0 0 20px;font-weight:700;font-size:16px">${escapeHtml(from?.name ?? APPS[message.app ?? CURRENT_APP].name)}</p>
    ${paragraphs.map((part, index) => `<p style="margin:0 0 ${index === paragraphs.length - 1 ? 24 : 14}px;font-size:15px;line-height:1.55">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`).join('\n    ')}
    ${sectionHtml}${action ? `<p style="margin:0 0 24px"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:${colour};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:11px 20px;border-radius:9px">${escapeHtml(action.label)}</a></p>
    ` : ''}<p style="margin:0;font-size:13px;line-height:1.5;color:#6f6c64">${escapeHtml(message.footnote)}</p>${footerLink ? `
    <p style="margin:10px 0 0;font-size:13px"><a href="${escapeHtml(footerLink.url)}" style="color:#6f6c64">${escapeHtml(footerLink.label)}</a></p>` : ''}
  </div>
</body></html>`;
  return { html, text };
}

/**
 * Whether an address may be written to. A staging copy holds real people's
 * addresses, so there only the ones listed get anything. Pure.
 */
export function mayEmail(to: string, setting: { isStaging: boolean; stagingEmailAllow: readonly string[] }): boolean {
  if (!setting.isStaging) return true;
  const address = to.toLowerCase();
  return setting.stagingEmailAllow.some((entry) => address === entry || address.endsWith(`@${entry.replace(/^@/, '')}`));
}

/** An address at a domain kept for examples (RFC 2606), as made-up people have. Mail to one only ever comes back, and that counts against the sender. */
export const isMadeUp = (address: string): boolean => /[@.](example|invalid|test|localhost)$/i.test(address.trim());

/** `College <noreply@…>`: the college's name on the platform's verified address. */
export function senderFor(message: Pick<OutgoingEmail, 'from'>): string {
  if (!message.from) return env.EMAIL_FROM;
  const address = env.EMAIL_FROM.match(/<([^>]+)>/)?.[1] ?? env.EMAIL_FROM;
  return `"${message.from.name.replace(/["\\\r\n<>]/g, '')}" <${address}>`;
}

/** A message as the provider takes it. */
export const toProvider = (message: OutgoingEmail) => ({
  from: senderFor(message),
  to: message.to,
  subject: message.subject,
  ...renderEmail(message),
  ...(message.from?.replyTo ? { replyTo: message.from.replyTo } : {}),
  ...(message.headers ? { headers: message.headers } : {}),
});

/** Sends one email. Returns false when it could not be delivered. */
export async function sendEmail(message: OutgoingEmail): Promise<boolean> {
  if (!mayEmail(message.to, env)) {
    console.info(`[email] staging: held back "${message.subject}"`);
    return false;
  }

  if (!env.RESEND_API_KEY) {
    if (!env.isProduction) {
      console.info(`[email] (not sent — RESEND_API_KEY is unset)\n  to: ${message.to}\n  ${message.subject}\n  ${message.action?.url ?? ''}`);
    } else {
      console.warn(`[email] dropped "${message.subject}": RESEND_API_KEY is not configured.`);
    }
    return false;
  }

  if (isMadeUp(message.to)) {
    console.info(`[email] held back "${message.subject}": nobody can have that address`);
    return false;
  }

  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const send = () => resend.emails.send({
      ...toProvider(message),
      ...(message.attachments?.length
        ? {
            attachments: message.attachments.map((file) => ({
              filename: file.filename,
              content: Buffer.from(file.content).toString('base64'),
              contentType: file.contentType,
            })),
          }
        : {}),
    });
    let { error } = await send();
    // The provider takes a few a second. A busy moment is worth waiting out.
    for (let tries = 1; error?.name === 'rate_limit_exceeded' && tries <= 4; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, tries * 600));
      ({ error } = await send());
    }
    if (error) {
      console.error('[email] provider rejected the message:', error);
      return false;
    }
    return true;
  } catch (error) {
    // A mail outage must not fail the request that triggered the email.
    console.error('[email] delivery failed:', error);
    return false;
  }
}

export function sendVerificationEmail(to: string, name: string, rawToken: string): Promise<boolean> {
  const url = `${env.APP_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to,
    subject: `Confirm your ${APPS[CURRENT_APP].name} account`,
    intro: `Hi ${name.split(' ')[0]} — confirm this is your address and your account is ready.`,
    action: { label: 'Confirm email', url },
    footnote: 'This link works for 48 hours. If you did not create an account, ignore this email and nothing happens.',
  });
}

export function sendPasswordResetEmail(to: string, name: string, rawToken: string): Promise<boolean> {
  const url = `${env.APP_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to,
    subject: `Reset your ${APPS[CURRENT_APP].name} password`,
    intro: `Hi ${name.split(' ')[0]} — someone asked to reset the password on this account. If that was you, choose a new one below.`,
    action: { label: 'Choose a new password', url },
    footnote: 'This link works for one hour and only once. If you did not ask for it, ignore this email — your password has not changed.',
  });
}
