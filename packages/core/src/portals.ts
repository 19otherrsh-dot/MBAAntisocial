import { ARTS } from './portals/arts';
import { ENGINEERING } from './portals/engineering';
import { GENERAL } from './portals/general';
import { LAW } from './portals/law';
import { MANAGEMENT } from './portals/management';
import { MEDICINE } from './portals/medicine';
import { PORTAL_IDS, type Portal, type PortalId } from './portals/types';

export { PORTAL_IDS, type Course, type Portal, type PortalId, type Words } from './portals/types';

export const PORTALS: Record<PortalId, Portal> = { engineering: ENGINEERING, medicine: MEDICINE, law: LAW, management: MANAGEMENT, arts: ARTS, general: GENERAL };
/** In the order they are offered. */
export const EVERY_PORTAL: readonly Portal[] = PORTAL_IDS.map((id) => PORTALS[id]);

export const isPortal = (id: unknown): id is PortalId => typeof id === 'string' && Object.hasOwn(PORTALS, id);
/** The portal for an id that may be missing or from a newer version. */
export const portalOf = (id: string | null | undefined): Portal => (isPortal(id) ? PORTALS[id] : GENERAL);
