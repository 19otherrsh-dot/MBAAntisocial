import { requestRoute } from '@campus/core/routes/referrals';
import { admitMember } from '@/lib/help';

export const PATCH = requestRoute(admitMember);
