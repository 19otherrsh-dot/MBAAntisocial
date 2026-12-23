import { z } from 'zod';
import { ok, route } from '../api/handler';
import { ApiError } from '../api/errors';
import { deleteAccount, exportAccount } from '../account/lifecycle';
import { recordAudit } from '../audit';
import User from '../models/User';
import { revokeAllSessions } from '../security/sessions';

/** Downloads everything stored about the caller, as one JSON file. */
export const exportMe = (fileName: string) =>
  route({ rateLimit: 'account' }, async ({ actor }) => {
    const data = await exportAccount(actor.id);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}-${new Date().toISOString().slice(0, 10)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  });

const deleteSchema = z.object({
  password: z.string().min(1, 'Enter your password to confirm.'),
  confirm: z.literal('DELETE', { message: 'Type DELETE to confirm.' }),
  /** Also ask their colleges to delete the records they keep. */
  askColleges: z.boolean().default(false),
});

/**
 * Deletes the caller's account. Needs the password, so an unattended laptop
 * or a stolen session cannot do it. Works with no college open in this app:
 * leaving must never depend on being let in.
 */
export const deleteMe = route({ body: deleteSchema, rateLimit: 'account', anyCollege: true }, async ({ actor, body }) => {
  const user = await User.findById(actor.id).select('+password');
  if (!user || !(await user.comparePassword(body.password))) {
    throw ApiError.unprocessable('Some fields need fixing.', { password: 'That password is not right.' });
  }
  await deleteAccount(actor.id, { askColleges: body.askColleges });
  // Recorded without the person's name: the account is gone, the fact that it
  // was deleted (and when) is what the institute may need to show.
  await recordAudit({
    actor: { id: actor.id, campus: actor.campus, role: actor.role },
    action: 'account.deleted',
    target: { type: 'user', id: actor.id },
  });
  return ok({ deleted: true });
});

/** "Sign out everywhere", this device included. */
export const signOutEverywhere = route({ rateLimit: 'account' }, async ({ actor }) => {
  await revokeAllSessions(actor.id);
  await recordAudit({
    actor: { id: actor.id, campus: actor.campus, name: actor.name, role: actor.role },
    action: 'sessions.revoked',
    target: { type: 'user', id: actor.id, label: actor.name },
    detail: { by: 'self' },
  });
  return ok({ signedOut: true });
});
