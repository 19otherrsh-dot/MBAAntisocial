import { z } from 'zod';
import { CAMPUSES } from './constants';
import { languagesOn } from './i18n/languages';
import type { AppId } from './models/Institute';

/** An address on this machine. */
const standIn = z.string().regex(/^http:\/\/(localhost|127\.0\.0\.1):\d+$/).optional();

/**
 * Validated environment. Importing this module fails fast at boot with a
 * readable message rather than surfacing `undefined` deep inside a request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .refine(
      (v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'),
      'MONGODB_URI must be a mongodb:// or mongodb+srv:// connection string'
    ),

  MONGODB_DB_NAME: z.string().min(1).optional(),

  AUTH_SECRET: z
    .string()
    .min(32, 'AUTH_SECRET must be at least 32 characters. Generate one with: npx auth secret'),

  /**
   * Key for secrets stored in the database (two-step verification). Optional:
   * without it a key is derived from AUTH_SECRET — but then rotating
   * AUTH_SECRET disables everyone's two-step codes. Set it in production.
   */
  DATA_ENCRYPTION_KEY: z.string().min(32, 'DATA_ENCRYPTION_KEY must be at least 32 characters.').optional(),

  /** Public origin, used to build absolute meeting/callback URLs. */
  APP_URL: z.string().url().default('http://localhost:3000'),

  /**
   * Languages people can choose, such as `en,hi`. Leave out any whose words a
   * native reader has not checked. See `src/i18n/`.
   */
  LANGUAGES: z.string().default('en'),

  /**
   * The apps in the stores that belong to these sites, one for each side:
   * `alumni=com.example.alumni/AB:CD:…`, several separated by commas, and
   * several fingerprints by `+`. Proves to a phone that app and site are ours.
   */
  ANDROID_APPS: z.string().regex(/^(student|alumni)=[\w.]+\/[0-9A-F:+]+(,(student|alumni)=[\w.]+\/[0-9A-F:+]+)*$/, 'ANDROID_APPS must look like alumni=com.example.alumni/AB:CD:…').optional(),
  /** The same for iPhone: `alumni=TEAMID1234.com.example.alumni`. */
  APPLE_APPS: z.string().regex(/^(student|alumni)=[A-Z0-9]{10}\.[\w.-]+(,(student|alumni)=[A-Z0-9]{10}\.[\w.-]+)*$/, 'APPLE_APPS must look like alumni=TEAMID1234.com.example.alumni').optional(),

  /** The platform's own address, for questions about privacy and reports of security problems. Shown publicly. */
  SUPPORT_EMAIL: z.email().optional(),

  /** Where each app lives, so one can link to another. APP_URL is this app's own. */
  STUDENT_APP_URL: z.string().url().optional(),
  ALUMNI_APP_URL: z.string().url().optional(),

  /** `staging` marks a rehearsal copy: hidden from search engines, labelled on every page, and quiet by email. */
  APP_ENV: z.enum(['production', 'staging']).default('production'),
  /** On staging, the only addresses or domains email may go to, comma-separated. Empty means nobody. */
  STAGING_EMAIL_ALLOW: z.string().default(''),

  /**
   * Comma-separated email domains allowed to register, e.g. "iima.ac.in,iimb.ac.in".
   * Empty means open registration — appropriate for the Open Edition, but a
   * campus rollout should pin this so a batch stays a batch.
   */
  ALLOWED_EMAIL_DOMAINS: z.string().default(''),

  /**
   * Binds an email domain to the campus it proves membership of, as
   * comma-separated `domain=Campus` pairs:
   *
   *   CAMPUS_EMAIL_DOMAINS=iima.ac.in=IIM Ahmedabad,iimb.ac.in=IIM Bangalore
   *
   * Everything in the product is scoped by campus, so a campus the user simply
   * picks from a dropdown is not a boundary at all. Once a campus is listed
   * here, only its own addresses can register into it.
   *
   * Colleges now carry their own domains, set on the Platform page. This still
   * works for the original list, and a college's own record wins.
   */
  CAMPUS_EMAIL_DOMAINS: z.string().default(''),

  /** IANA zone the campus lives in. Days, streaks, and deadlines roll over here. */
  APP_TIME_ZONE: z.string().min(1).default('Asia/Kolkata'),

  /** Transactional email (verification, password reset, digest). Optional. */
  RESEND_API_KEY: z.string().min(1).optional(),
  /** Signs the provider's notices of bounces and spam complaints. Set it before sending to a list. */
  RESEND_WEBHOOK_SECRET: z.string().min(1).optional(),
  /** Most emails to alumni one college may send in a day. New senders who start fast end up in spam. */
  MAIL_DAILY_LIMIT_PER_COLLEGE: z.coerce.number().int().min(1).default(2_000),
  EMAIL_FROM: z.string().min(3).default('MBAAntisocial <noreply@mbaantisocial.com>'),

  /**
   * Whether a new account must confirm its address before signing in. Defaults
   * to on whenever email can actually be sent, and off otherwise — requiring a
   * link nobody can receive would lock every new account out.
   */
  REQUIRE_EMAIL_VERIFICATION: z.enum(['true', 'false']).optional(),

  /** Gemini model id for the AI interviewer and resume roast. */
  GEMINI_MODEL: z.string().min(1).default('gemini-flash-latest'),

  /**
   * AI allowances. A request is one interviewer reply, one debrief, or one
   * resume roast. The campus limit is what bounds the monthly bill; the
   * personal one stops a single account spending it.
   */
  AI_DAILY_LIMIT_PER_PERSON: z.coerce.number().int().min(0).default(60),
  AI_MONTHLY_LIMIT_PER_CAMPUS: z.coerce.number().int().min(0).default(10_000),

  /**
   * Web push, for notifications with the app closed. Optional. Generate the
   * pair once with: npx web-push generate-vapid-keys
   */
  VAPID_PUBLIC_KEY: z.string().min(80).optional(),
  VAPID_PRIVATE_KEY: z.string().min(40).optional(),
  /** Who the push services can contact: a mailto: or https: address. */
  VAPID_SUBJECT: z
    .string()
    .regex(/^(mailto:|https:\/\/)/, 'VAPID_SUBJECT must start with mailto: or https://')
    .optional(),

  /**
   * Calendars people may connect: `google`, `microsoft`, or both, separated by
   * a comma. Each uses the same keys as signing in with it, and needs its
   * calendar permissions set up first; see HANDOFF.
   */
  CALENDAR_SYNC: z.string().default(''),
  /** For tests: a stand-in for Google and Microsoft. On this machine only, so it can never point tokens elsewhere. */
  CALENDAR_STAND_IN: standIn,
  /** The same, for Razorpay and for the file store. */
  PAYMENTS_STAND_IN: standIn,
  FILE_STORE_STAND_IN: standIn,

  /** Product analytics (PostHog project API key). Optional; off without it. */
  POSTHOG_KEY: z.string().min(1).optional(),
  POSTHOG_HOST: z.string().url().default('https://eu.i.posthog.com'),

  /** Pusher, for realtime delivery. Optional: without it the app polls on load. */
  PUSHER_APP_ID: z.string().min(1).optional(),
  PUSHER_SECRET: z.string().min(1).optional(),
  NEXT_PUBLIC_PUSHER_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_PUSHER_CLUSTER: z.string().min(1).optional(),
});

/** Treats `KEY=` in an env file the same as the key being absent. */
function withoutEmptyValues(source: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined && value !== '') out[key] = value;
  }
  return out;
}

const parsed = envSchema.safeParse(withoutEmptyValues(process.env));

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  throw new Error(
    `Invalid environment configuration.\n${issues}\n\nCopy .env.example to .env.local and fill in the values.`
  );
}

const raw = parsed.data;

function parseCampusDomains(value: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of value.split(',')) {
    const [domain, campus] = pair.split('=').map((part) => part?.trim());
    if (!domain || !campus) continue;
    if (!(CAMPUSES as readonly string[]).includes(campus)) {
      throw new Error(
        `CAMPUS_EMAIL_DOMAINS names "${campus}", which is not one of the original colleges. Set the domains of newer ones on the Platform page.`
      );
    }
    map.set(domain.toLowerCase(), campus);
  }
  return map;
}

const campusDomains = parseCampusDomains(raw.CAMPUS_EMAIL_DOMAINS);

/** Push services want a contact address; the app's own address is a valid one once it is on https. */
const vapidSubject = raw.VAPID_SUBJECT ?? (raw.APP_URL.startsWith('https://') ? raw.APP_URL : undefined);

/** `student=…,alumni=…`, taken apart. */
const eachApp = (setting = ''): Array<[string, string]> => setting.split(',').filter(Boolean).map((entry) => [entry.slice(0, entry.indexOf('=')), entry.slice(entry.indexOf('=') + 1)]);

export const env = {
  ...raw,
  VAPID_SUBJECT: vapidSubject ?? '',
  pushConfigured: Boolean(raw.VAPID_PUBLIC_KEY && raw.VAPID_PRIVATE_KEY && vapidSubject),
  isProduction: raw.NODE_ENV === 'production',
  isDevelopment: raw.NODE_ENV === 'development',
  allowedEmailDomains: raw.ALLOWED_EMAIL_DOMAINS.split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  campusDomains,
  calendarSync: raw.CALENDAR_SYNC.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean),
  isStaging: raw.APP_ENV === 'staging',
  stagingEmailAllow: raw.STAGING_EMAIL_ALLOW.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean),
  languages: languagesOn(raw.LANGUAGES),
  androidApps: Object.fromEntries(eachApp(raw.ANDROID_APPS).map(([app, value]) => { const [id, prints] = value.split('/'); return [app, { id, fingerprints: prints.split('+') }]; })) as Partial<Record<AppId, { id: string; fingerprints: string[] }>>,
  appleApps: Object.fromEntries(eachApp(raw.APPLE_APPS)) as Partial<Record<AppId, string>>,
  emailConfigured: Boolean(raw.RESEND_API_KEY),
  requireEmailVerification:
    raw.REQUIRE_EMAIL_VERIFICATION !== undefined
      ? raw.REQUIRE_EMAIL_VERIFICATION === 'true'
      : Boolean(raw.RESEND_API_KEY),
  pusherConfigured: Boolean(
    raw.PUSHER_APP_ID && raw.PUSHER_SECRET && raw.NEXT_PUBLIC_PUSHER_KEY && raw.NEXT_PUBLIC_PUSHER_CLUSTER
  ),
} as const;

/** True when the address is eligible to register under the current policy. */
export function isEmailDomainAllowed(email: string): boolean {
  if (env.allowedEmailDomains.length === 0) return true;
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;
  return env.allowedEmailDomains.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`));
}

function domainOf(email: string): string | null {
  return email.split('@')[1]?.toLowerCase() ?? null;
}

/** The campus an address proves membership of, or null when its domain is unbound. */
export function campusForEmail(email: string): string | null {
  const domain = domainOf(email);
  if (!domain) return null;
  for (const [bound, campus] of env.campusDomains) {
    if (domain === bound || domain.endsWith(`.${bound}`)) return campus;
  }
  return null;
}

/** True when at least one email domain has been bound to `campus`. */
export function isCampusBound(campus: string): boolean {
  for (const bound of env.campusDomains.values()) {
    if (bound === campus) return true;
  }
  return false;
}
