import { lookRoutes } from '@campus/core/routes/hidden';
import { HIDEABLE } from '@/lib/moderation/decide';

export const { GET, POST } = lookRoutes(HIDEABLE, { requireModerator: true });
