import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { ROLE_TRACKS } from '@campus/core/constants';
import { findMentors } from '@campus/core/mentoring/find';
import { FORMAT_IDS } from '@campus/core/mentoring/formats';
import { askingRoute } from '@/lib/help';

const query = z.object({
  q: z.string().trim().max(80).optional(),
  track: z.enum(ROLE_TRACKS).optional(),
  company: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  format: z.enum(FORMAT_IDS).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});

export const GET = askingRoute({ query }, async ({ actor, query }) => ok(await findMentors(actor, query)));
