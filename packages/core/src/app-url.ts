import { CURRENT_APP } from './apps';
import { env } from './env';
import type { AppId } from './models/Institute';

/** A page in either app. Falls back to this app's own address when the other's is not set. */
export function appUrl(app: AppId, path = ''): string {
  const origins: Record<AppId, string | undefined> = { student: env.STUDENT_APP_URL, alumni: env.ALUMNI_APP_URL };
  const origin = app === CURRENT_APP ? env.APP_URL : (origins[app] ?? env.APP_URL);
  return `${origin.replace(/\/$/, '')}${path}`;
}
