import { z } from 'zod';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { institutes } from '@campus/core/institutes/directory';
import InstituteModel from '@campus/core/models/Institute';

export const settingsSchema = z.object({
  replyTo: z.union([z.literal(''), z.email('Enter an email address.').max(200)]),
  joinOpen: z.boolean(),
});

export async function saveOfficeSettings(by: Actor, settings: z.infer<typeof settingsSchema>): Promise<void> {
  await InstituteModel.updateOne({ key: by.campus }, { $set: { alumniOffice: settings } }, { runValidators: true });
  institutes.forget();
  await recordAudit({ actor: by, action: 'office.settings', target: { type: 'college', label: by.campusName }, detail: { joinOpen: settings.joinOpen } });
}
