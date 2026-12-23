import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { choiceSchema, ownProfile, profileSchema, setChoice, updateProfile } from '@/lib/people/profile';

export const GET = memberRoute({}, async ({ member }) => ok(await ownProfile(member)));

export const PATCH = memberRoute({ body: profileSchema, rateLimit: 'write' }, async ({ member, body }) => {
  await updateProfile(member, body);
  return ok({ done: true });
});

/** Saying yes or no to something. Kept apart from the profile, because each answer is put on record. */
export const POST = memberRoute({ body: choiceSchema, rateLimit: 'write' }, async ({ member, body }) => {
  await setChoice(member, body.choice, body.granted);
  return ok({ done: true });
});
