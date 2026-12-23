import { z } from 'zod';
import { route, ok } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { ADMIN_ROLES, MODERATOR_ROLES } from '@campus/core/constants';
import * as twoFactor from '@campus/core/security/two-factor';

/**
 * The caller's own two-step verification.
 *
 *   GET  → status, whether their role requires it, and whether this session
 *          is currently verified for privileged work.
 *   POST → begin | confirm | verify | regenerate | disable
 *
 * Every action that takes a code shares the `twoFactor` rate limit.
 */

const code = z.string().trim().min(6, 'Enter the code.').max(20);

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('begin') }),
  z.object({ action: z.literal('confirm'), code }),
  z.object({ action: z.literal('verify'), code }),
  z.object({ action: z.literal('regenerate'), code }),
  z.object({ action: z.literal('disable'), code }),
]);

export const GET = route({}, async ({ actor }) => {
  const current = await twoFactor.status(actor.id);
  return ok({
    ...current,
    required: MODERATOR_ROLES.includes(actor.role) || ADMIN_ROLES.includes(actor.role),
    verified: current.enabled && (await twoFactor.hasStepUp(actor.id, actor.sid)),
    stepUpHours: twoFactor.STEP_UP_HOURS,
  });
});

export const POST = route({ body: actionSchema, rateLimit: 'twoFactor' }, async ({ actor, body }) => {
  const audit = (action: 'security.two_factor_enabled' | 'security.two_factor_disabled') =>
    recordAudit({
      actor: { id: actor.id, campus: actor.campus, name: actor.name, role: actor.role },
      action,
      target: { type: 'user', id: actor.id, label: actor.name },
    });

  switch (body.action) {
    case 'begin':
      return ok(await twoFactor.beginEnrollment(actor.id));

    case 'confirm': {
      const recoveryCodes = await twoFactor.confirmEnrollment(actor.id, body.code);
      await audit('security.two_factor_enabled');
      return ok({ recoveryCodes });
    }

    case 'verify': {
      const until = await twoFactor.grantStepUp(actor.id, actor.sid, body.code);
      return ok({ verifiedUntil: until.toISOString() });
    }

    case 'regenerate':
      return ok({ recoveryCodes: await twoFactor.regenerateRecoveryCodes(actor.id, body.code) });

    case 'disable':
      await twoFactor.disable(actor.id, body.code);
      await audit('security.two_factor_disabled');
      return ok({ enabled: false });
  }
});
