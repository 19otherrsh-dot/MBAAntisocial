import { programmeRoutes } from '@campus/core/routes/programmes';
import { admitMember } from '@/lib/help';

export const { GET, PATCH } = programmeRoutes(admitMember);
