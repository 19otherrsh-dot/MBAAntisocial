import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import type { AppId } from './models/Institute';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

/**
 * The Next.js configuration every app shares: security headers, where the
 * repository starts, and where settings are read from. An app passes only what
 * is different about it, so a header tightened here is tightened everywhere.
 */
const REPO_ROOT = path.resolve(__dirname, '../../..');

const PAYMENT_PROVIDER = 'https://*.razorpay.com';

/** Only for apps that do not run at the APP_URL in the shared settings file. */
const LOCAL_URLS: Partial<Record<AppId, string>> = { alumni: 'http://localhost:3001' };

interface AppConfig {
  /** Which app this is. Decides who may use it and whose name is on its emails. */
  app: AppId;
  /** Browser features this app uses, e.g. `camera` for scanning tickets. Everything else is switched off. */
  allowFeatures?: Array<'camera' | 'microphone' | 'geolocation'>;
  /** Packages to load as they are instead of bundling, because they read files of their own. */
  external?: string[];
  /** Files read while running, by the address that needs them, so a deployment includes them. */
  files?: Record<string, string[]>;
  /** The one page that takes payments, e.g. `/pay/:id`. Only it may load the payment provider's form. */
  payPage?: string;
}

/**
 * Content Security Policy, the "without nonces" form from the Next.js guide.
 *
 * A nonce-based policy would force every page to render on demand; this one
 * keeps static pages static. Scripts may only come from this origin (plus the
 * inline bootstrap Next.js emits), so injected markup cannot pull in a script
 * from anywhere else. The connect list is the realtime provider and where files
 * are uploaded to; images may be any https source because profile pictures are
 * user-supplied links. `trusted` is let in as well, on the payment page alone.
 */
function contentSecurityPolicy(isDev: boolean, servedOverHttps: boolean, trusted = ''): string {
  const also = trusted && ` ${trusted}`;
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}${also}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://*.pusher.com wss://*.pusher.com https://*.sentry.io https://api.cloudinary.com${isDev ? ' ws:' : ''}${also}`,
    ...(trusted ? [`frame-src ${trusted}`] : []),
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self'${also}`,
    "frame-ancestors 'none'",
    ...(servedOverHttps ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

function permissionsPolicy(allowed: AppConfig['allowFeatures'] = []): string {
  const features = (['camera', 'microphone', 'geolocation'] as const).map(
    (feature) => `${feature}=(${allowed.includes(feature) ? 'self' : ''})`
  );
  return features.join(', ');
}

export function defineAppConfig(app: AppConfig) {
  return (phase: string): NextConfig => {
    // Settings live in one file at the top of the repository and serve every
    // app and script. Next only looks in the app's own folder, so load it here.
    // Anything already in the real environment wins, as usual.
    loadEnvConfig(REPO_ROOT, phase === PHASE_DEVELOPMENT_SERVER, undefined, true);

    const isDev = process.env.NODE_ENV !== 'production';
    /*
     * One settings file serves every app, but each has an address of its own.
     * ALUMNI_APP_URL and the like name it when they run side by side; a separate
     * deployment simply sets APP_URL.
     */
    const ownUrl = process.env[`${app.app.toUpperCase()}_APP_URL`] ?? (isDev ? LOCAL_URLS[app.app] : undefined);
    if (ownUrl) {
      process.env.APP_URL = ownUrl;
      process.env.AUTH_URL = ownUrl;
    }
    /*
     * Only an HTTPS deployment may tell browsers to upgrade requests: on plain
     * HTTP (local, a LAN demo, a container without TLS in front) it would
     * rewrite the app's own asset URLs to an https origin that is not there.
     */
    const servedOverHttps = (process.env.APP_URL ?? '').startsWith('https://');

    const config: NextConfig = {
      env: { CAMPUS_APP: app.app, NEXT_PUBLIC_STAGING: process.env.APP_ENV === 'staging' ? '1' : '' },
      turbopack: { root: REPO_ROOT },
      outputFileTracingRoot: REPO_ROOT,
      ...(app.external ? { serverExternalPackages: app.external } : {}),
      ...(app.files ? { outputFileTracingIncludes: app.files } : {}),

      // A self-contained server bundle in .next/standalone, for the Docker image,
      // which sets NEXT_OUTPUT=standalone. Off otherwise, so `npm start` works and
      // Vercel deploys as usual.
      ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' as const } : {}),

      poweredByHeader: false,

      async headers() {
        return [
          {
            source: '/(.*)',
            headers: [
              { key: 'Content-Security-Policy', value: contentSecurityPolicy(isDev, servedOverHttps) },
              { key: 'X-Content-Type-Options', value: 'nosniff' },
              { key: 'X-Frame-Options', value: 'DENY' },
              { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
              { key: 'Permissions-Policy', value: permissionsPolicy(app.allowFeatures) },
              { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
              // Search engines must never list the staging copy.
              ...(process.env.APP_ENV === 'staging' ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
              // HTTPS only, once deployed. Two years, as preload lists require.
              ...(servedOverHttps
                ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]
                : []),
            ],
          },
          // The later of two rules for a page wins, header by header.
          ...(app.payPage
            ? [{
                source: app.payPage,
                headers: [
                  { key: 'Content-Security-Policy', value: contentSecurityPolicy(isDev, servedOverHttps, PAYMENT_PROVIDER) },
                  // Some banks ask for their password in a window of their own.
                  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
                ],
              }]
            : []),
          {
            // The worker must never be served from a cache, or a fix to it can take
            // days to reach anyone who has the app installed.
            source: '/sw.js',
            headers: [
              { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
              { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
              { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
            ],
          },
        ];
      },
    };

    /*
     * Sentry's build plugin only matters for uploading source maps, which needs
     * an auth token. Without one the config is returned untouched, so a
     * deployment that does not use Sentry builds exactly as before.
     */
    return process.env.SENTRY_AUTH_TOKEN
      ? withSentryConfig(config, {
          org: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          authToken: process.env.SENTRY_AUTH_TOKEN,
          silent: !process.env.CI,
          widenClientFileUpload: true,
        })
      : config;
  };
}
