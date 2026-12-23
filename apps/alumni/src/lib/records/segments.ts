import { z } from 'zod';
import { criteriaSchema, describe, recordsWhere } from '@campus/core/alumni/criteria';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { Segment } from '@campus/core/models/Campaign';
import AlumniRecord from '@campus/core/models/AlumniRecord';

/** Saved choices of alumni, e.g. "MBA, 2015 to 2020, in Pune". They hold the choice, not the people, so they never go stale. */
export const segmentSchema = z.object({ name: z.string().trim().min(2, 'Give it a name.').max(80), criteria: criteriaSchema });

export async function listSegments(campus: string) {
  const rows = await Segment.find({ campus }).sort({ name: 1 }).limit(100).lean();
  return Promise.all(rows.map(async ({ _id, name, criteria }) => ({
    id: String(_id), name, criteria, summary: describe(criteria), records: await AlumniRecord.countDocuments(recordsWhere(campus, criteria)),
  })));
}
export type SegmentRow = Awaited<ReturnType<typeof listSegments>>[number];

export async function saveSegment(by: Actor, input: z.infer<typeof segmentSchema>): Promise<{ id: string }> {
  const criteria = Object.fromEntries(Object.entries(input.criteria).filter(([, value]) => value !== undefined && value !== ''));
  if (Object.keys(criteria).length === 0) throw ApiError.badRequest('Choose something to narrow it by first.');
  const doc = await Segment.create({ name: input.name, criteria, campus: by.campus, createdBy: by.id }).catch((error: { code?: number }) => {
    if (error.code === 11000) throw ApiError.unprocessable('Some fields need fixing.', { name: 'There is already a segment with that name.' });
    throw error;
  });
  return { id: String(doc._id) };
}

export async function deleteSegment(campus: string, id: string): Promise<void> {
  await Segment.deleteOne({ _id: id, campus });
}
