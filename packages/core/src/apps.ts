import type { UserRole } from './constants';
import type { AppId } from './models/Institute';

/** Which app is running, set by its `next.config.ts`. */
export const CURRENT_APP = (process.env.CAMPUS_APP ?? 'student') as AppId;

interface AppInfo {
  /** Shown in emails and page titles. */
  name: string;
  /** Who the app is for. College staff can use both; student moderators are students, so not the alumni app. */
  roles: readonly UserRole[];
  /** Whether an institute address is enough to make an account here. Otherwise joining takes an invitation. */
  selfSignup: boolean;
}

export const APPS: Record<AppId, AppInfo> = {
  // A working name, since it is no longer only for one degree. Change it here.
  student: { name: 'Antisocial', roles: ['student', 'mentor', 'alumni', 'moderator', 'placement_office', 'admin'], selfSignup: true },
  // A working name. Change it here once the platform has one.
  alumni: { name: 'Alumni Network', roles: ['alumni', 'alumni_office', 'placement_office', 'admin'], selfSignup: false },
};

/** Whether a membership opens an app: the college is open, has it switched on, and the role belongs there. Pure. */
export function mayUse(
  app: AppId,
  institute: { status: 'active' | 'paused'; apps: Record<AppId, boolean> },
  membership: { role: UserRole }
): boolean {
  return institute.status === 'active' && institute.apps[app] && APPS[app].roles.includes(membership.role);
}
