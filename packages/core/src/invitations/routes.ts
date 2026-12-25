import { z } from 'zod';
import { created, ok, publicRoute, route } from '../api/handler';
import { USER_ROLES } from '../constants';
import { newPassword } from '../routes/schemas';
import { acceptAsMember, acceptAsNewcomer, cancelInvitation, invite, pendingInvitations, previewInvitation } from './service';
import { studiesSchema } from '../portals/schema';

const token = z.string().min(20).max(100);
const standing = {
  batch: z.string().trim().min(4).max(20).optional(),
  studies: studiesSchema.optional(),
};

export const inviteFields = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  role: z.enum(USER_ROLES),
});

/** A college admin's own invitations. */
export const listInvitations = route({ requireAdmin: true }, async ({ actor }) => ok({ invitations: await pendingInvitations(actor.campus) }));

export const createInvitation = route({ requireAdmin: true, body: inviteFields, rateLimit: 'write' }, async ({ actor, body }) =>
  created(await invite(actor, { ...body, campus: actor.campus }))
);

export const deleteInvitation = route(
  { requireAdmin: true, query: z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i) }), rateLimit: 'write' },
  async ({ actor, query }) => {
    await cancelInvitation(actor, actor.campus, query.id);
    return ok({ cancelled: true });
  }
);

/** The invited person's side. POST rather than GET, so the token stays out of server logs. */
export const openInvitationRoute = publicRoute({ body: z.object({ token }), rateLimit: 'login' }, async ({ body }) =>
  ok(await previewInvitation(body.token))
);

export const acceptInvitation = route({ anyCollege: true, body: z.object({ token, ...standing }), rateLimit: 'write' }, async ({ actor, body }) =>
  ok(await acceptAsMember(body.token, actor.id, body))
);

export const registerFromInvitation = publicRoute(
  {
    body: z.object({
      token,
      ...standing,
      name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
      password: newPassword,
    }),
    rateLimit: 'register',
  },
  async ({ body }) => created(await acceptAsNewcomer(body.token, body))
);
