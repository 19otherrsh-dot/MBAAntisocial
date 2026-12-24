import { z } from 'zod';
import { CV_SECTIONS, SECTION_META, type CvSection } from './content';

/** How a college wants its CVs to look, so that a whole batch’s read alike to a recruiter. Pure. */
export const formatSchema = z.object({
  /** In the order they are printed. A section left out is not printed. */
  sections: z.array(z.object({ id: z.enum(CV_SECTIONS), label: z.string().trim().max(40).default('') }))
    .min(1, 'Keep at least one section.')
    .refine((sections) => new Set(sections.map(({ id }) => id)).size === sections.length, 'Each section can appear once.'),
  pages: z.union([z.literal(1), z.literal(2)]),
  /** Longest a point may be, in characters. */
  pointLength: z.number().int().min(60, 'At least 60.').max(300, 'At most 300.'),
  logo: z.boolean(),
  /** The college’s own rules, shown beside the editor. */
  notes: z.string().trim().max(1000).default(''),
});
export type CvFormat = z.infer<typeof formatSchema>;

export const DEFAULT_FORMAT: CvFormat = {
  sections: CV_SECTIONS.map((id) => ({ id, label: '' })), pages: 1, pointLength: 180, logo: true, notes: '',
};

export const labelOf = (section: CvFormat['sections'][number]): string => section.label || SECTION_META[section.id].label;
export const isPrinted = (format: CvFormat, id: CvSection): boolean => format.sections.some((section) => section.id === id);
