import { ApiError } from '../api/errors';
import { PORTAL_IDS, type PortalId } from '../portals';

/** The fields of study a college has, in their usual order. One that has picked none has them all. */
export const portalsAt = ({ portals }: { portals: readonly PortalId[] }): readonly PortalId[] => (portals.length ? PORTAL_IDS.filter((id) => portals.includes(id)) : PORTAL_IDS);

/** Where someone starts before they have said what they study. */
export const usualPortalAt = (institute: { portals: readonly PortalId[] }): PortalId => {
  const [first, ...more] = portalsAt(institute);
  return more.length === 0 ? first : 'general';
};

/** Refuses a field the college does not have. What someone studies already is left alone, since a college can stop offering it. */
export function assertOffered(institute: { name: string; portals: readonly PortalId[] }, portal: PortalId, already?: PortalId): void {
  if (portal === already || portalsAt(institute).includes(portal)) return;
  throw ApiError.unprocessable('Some fields need fixing.', { 'studies.portal': `${institute.name} does not have that field. Pick another.` });
}
