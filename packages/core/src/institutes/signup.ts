import type { Institute } from './directory';

export type SignupDecision = { allow: true } | { allow: false; field: 'campus' | 'email'; message: string };

/**
 * Whether an address may create its own account at a college. Pure.
 *
 * The college is the boundary every query is scoped by, so it cannot be
 * something a person merely claims: an address at a known domain decides the
 * college, and a college with domains accepts nothing else.
 */
export function decideSignup(chosen: Institute | null, proven: Institute | null): SignupDecision {
  if (!chosen || chosen.status !== 'active') {
    return { allow: false, field: 'campus', message: 'Pick your institute from the list.' };
  }
  if (proven && proven.key !== chosen.key) {
    return { allow: false, field: 'campus', message: `That address belongs to ${proven.name}. Pick it as your institute.` };
  }
  if (proven) return { allow: true };
  if (chosen.emailDomains.length > 0) {
    return { allow: false, field: 'email', message: `${chosen.name} accounts need an institute email address.` };
  }
  if (!chosen.openSignup) {
    return { allow: false, field: 'campus', message: `${chosen.name} is by invitation. Ask its admin to invite you.` };
  }
  return { allow: true };
}

/** Colleges worth offering on the sign-up form: those someone could actually join from it. */
export function joinable(institutes: Institute[], app: keyof Institute['apps']): Institute[] {
  return institutes.filter(
    (institute) => institute.status === 'active' && institute.apps[app] && (institute.openSignup || institute.emailDomains.length > 0)
  );
}
