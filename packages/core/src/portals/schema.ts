import { z } from 'zod';
import { PORTAL_IDS } from '../portals';
import { LONGEST_COURSE } from './studies';

/** What someone says they study. The course is a name they may type themselves, so nobody's is missing. */
export const studiesSchema = z.object({
  portal: z.enum(PORTAL_IDS, { message: 'Pick the field you study.' }),
  course: z.string().trim().min(1, 'Say which course you are on.').max(60),
  department: z.string().trim().max(80).default(''),
  years: z.coerce.number().int().min(1).max(LONGEST_COURSE),
  year: z.coerce.number().int().min(1, 'Pick your year.').max(LONGEST_COURSE),
}).refine(({ year, years }) => year <= years, { message: 'That course is not that long.', path: ['year'] });
