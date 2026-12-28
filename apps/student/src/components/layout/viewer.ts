import { ADMIN_ROLES, MODERATOR_ROLES, STAFF_ROLES } from '@campus/core/constants';
import { useMe } from '@/lib/client/me';
import type { Looker } from './navigation';

/** Which pages someone gets to see in the menu. The pages check again for themselves. */
export function useViewer(): Looker {
  const { me, role } = useMe();
  return {
    canModerate: role !== null && MODERATOR_ROLES.includes(role),
    isStaff: role !== null && STAFF_ROLES.includes(role),
    isAdmin: role !== null && ADMIN_ROLES.includes(role),
    isOperator: me?.isOperator,
    canAsk: me?.canAskAlumni,
  };
}
