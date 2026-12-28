import { type UserRole } from '@campus/core/constants';
import type { PortalId } from '@campus/core/portals';

/** Someone at the college, as an admin sees them. */
export interface Person {
  _id: string;
  name: string;
  email: string;
  image: string;
  role: UserRole;
  portal: PortalId;
  course: string;
  department: string;
  years: number;
  year: number;
  batch: string;
  suspended: boolean;
  suspensionReason: string;
  joinedAt: string;
  lastActiveAt: string | null;
  sso: string[];
  twoFactor: boolean;
  unconfirmedAlum: boolean;
  isYou: boolean;
}

export type PersonAction = { person: Person; kind: 'role' | 'suspend' | 'restore' | 'confirm' | 'security' | 'studies' };
