import { hiddenRoutes } from '@campus/core/routes/hidden';
import { HIDEABLE } from '@/lib/feed/reports';

export const { GET, POST } = hiddenRoutes(HIDEABLE);
