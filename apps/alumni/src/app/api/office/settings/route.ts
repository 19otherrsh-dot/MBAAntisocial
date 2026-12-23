import { ok, route } from '@campus/core/api/handler';
import { saveOfficeSettings, settingsSchema } from '@/lib/records/settings';

export const PATCH = route({ requireAlumniOffice: true, body: settingsSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await saveOfficeSettings(actor, body);
  return ok({ done: true });
});
