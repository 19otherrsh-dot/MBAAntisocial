import { requestRoute } from '@campus/core/routes/referrals';
import { admitAsker } from '@/lib/help';

export const PATCH = requestRoute(admitAsker);
