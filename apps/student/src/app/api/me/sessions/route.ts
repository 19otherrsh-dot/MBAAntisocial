import { route, ok } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { revokeAllSessions } from '@campus/core/security/sessions';

/** "Sign out everywhere" — this device included. */
export const DELETE = route({ rateLimit: 'account' }, async ({ actor }) => {
  await revokeAllSessions(actor.id);
  await recordAudit({
    actor: { id: actor.id, campus: actor.campus, name: actor.name, role: actor.role },
    action: 'sessions.revoked',
    target: { type: 'user', id: actor.id, label: actor.name },
    detail: { by: 'self' },
  });
  return ok({ signedOut: true });
});
