import { ok } from '@campus/core/api/handler';
import { paymentSetup } from '@campus/core/payments/account';
import Chapter from '@campus/core/models/Chapter';
import { organiserRoute } from '@/lib/organiser';

/** What the event form offers: chapters within reach, and whether tickets can cost money. */
export const GET = organiserRoute({}, async ({ organiser }) => {
  const { actor, chapters } = organiser;
  const [open, setup] = await Promise.all([
    Chapter.find({ campus: actor.campus, archivedAt: { $exists: false }, ...(chapters ? { _id: { $in: chapters } } : {}) }).sort({ name: 1 }).select('name').lean(), chapters ? null : paymentSetup(actor.campus),
  ]);
  return ok({ chapters: open.map(({ _id, name }) => ({ id: String(_id), name })), wholeCollege: chapters === null, canSell: Boolean(setup?.account && setup.billing.legalName), taxed: Boolean(setup?.billing.gstin) });
});
