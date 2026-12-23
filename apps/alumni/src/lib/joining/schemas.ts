import { z } from 'zod';
import { CHOICE_IDS, type Choice } from '@campus/core/alumni/purposes';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'That does not look like a valid id.');
const text = (max: number) => z.string().trim().max(max);

/** What every way of joining with a link asks for. */
export const joiningFields = {
  token: z.string().max(2000),
  corrections: z.object({ employer: text(160), jobTitle: text(160), city: text(80), industry: text(80) }).partial().default({}),
  /** Not a default: an unticked box must arrive as an unticked box. */
  terms: z.literal(true, { message: 'Agree to the terms to continue.' }),
  choices: z.object(Object.fromEntries(CHOICE_IDS.map((id) => [id, z.boolean()])) as Record<Choice, z.ZodBoolean>),
};

/** What helps a college or a batchmate recognise someone. */
export const detailFields = {
  gradYear: z.coerce.number({ message: 'Enter a year.' }).int().min(1900, 'Enter a year like 2015.').max(new Date().getFullYear() + 1, 'Enter the year you graduated.'),
  programme: text(120).default(''),
  rollNumber: text(60).default(''),
  note: text(300).default(''),
};
