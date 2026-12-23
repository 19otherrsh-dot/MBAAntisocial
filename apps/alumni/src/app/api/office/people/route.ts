import { z } from 'zod';
import { containing } from '@campus/core/alumni/criteria';
import { ok, route } from '@campus/core/api/handler';
import AlumniProfile from '@campus/core/models/AlumniProfile';

/** Finding someone by name, to give them something. Whether they are in the directory makes no difference to their own college's office. */
export const GET = route({ requireAlumniOffice: true, query: z.object({ q: z.string().trim().min(2).max(80) }) }, async ({ actor, query }) => {
  const people = await AlumniProfile.find({ campus: actor.campus, name: containing(query.q) }).sort({ name: 1 }).limit(8).select('user name gradYear programme').lean();
  return ok({ people: people.map(({ user, name, gradYear, programme }) => ({ id: String(user), name, detail: [programme, gradYear].filter(Boolean).join(', ') })) });
});
