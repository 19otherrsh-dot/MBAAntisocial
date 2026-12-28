import { hiddenRoutes } from '@campus/core/routes/hidden';
import { HIDEABLE } from '@/lib/moderation/decide';

export const { GET, POST } = hiddenRoutes(HIDEABLE);
