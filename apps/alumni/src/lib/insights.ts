import { z } from 'zod';
import { PERIOD_IDS, type Period } from '@campus/core/reporting/report';

export const insightsQuery = z.object({
  days: z.coerce.number().default(90).refine((days): days is Period => (PERIOD_IDS as number[]).includes(days), 'Choose one of the periods.'),
});
