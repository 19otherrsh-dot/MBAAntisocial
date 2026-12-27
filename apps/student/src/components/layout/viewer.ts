import { MODERATOR_ROLES, STAFF_ROLES } from '@campus/core/constants';
import type { Me } from '@/lib/client/me';

/** Which pages someone gets to see in the menu. The pages check again for themselves. */
export const viewerOf = (me: Me | null) => ({
  canModerate: me ? MODERATOR_ROLES.includes(me.role) : false,
  isStaff: me ? STAFF_ROLES.includes(me.role) : false,
  isAdmin: me?.role === 'admin',
  isOperator: me?.isOperator,
  canAsk: me?.canAskAlumni,
});
