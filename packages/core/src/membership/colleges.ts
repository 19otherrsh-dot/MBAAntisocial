import { CURRENT_APP, mayUse } from '../apps';
import { defaultInstitute, institutes } from '../institutes/directory';
import { membershipsOf, type WithMemberships } from './access';

/** Every college the person can switch to in this app, for the menu. */
export async function collegesOf(user: WithMemberships, actor: { membershipId?: string }) {
  const known = new Map((await institutes.list()).map((institute) => [institute.key, institute]));
  const collegeOf = (campus: string) => known.get(campus) ?? defaultInstitute(campus);
  return membershipsOf(user)
    .filter((membership) => !membership.suspendedAt && mayUse(CURRENT_APP, collegeOf(membership.campus), membership))
    .map((membership) => ({
      id: String(membership._id),
      name: collegeOf(membership.campus).name,
      role: membership.role,
      active: String(membership._id) === actor.membershipId,
    }));
}
