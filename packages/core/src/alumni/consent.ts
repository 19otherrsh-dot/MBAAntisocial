import AlumniProfile from '../models/AlumniProfile';
import ConsentRecord, { type IConsentRecord } from '../models/ConsentRecord';
import { MailSuppression } from '../models/Campaign';
import User from '../models/User';
import { WRITTEN_IN, type Language } from '../i18n/languages';
import { CHOICE_IDS, PURPOSES, type Choice, type Purpose } from './purposes';

/** The profile switch each choice controls. */
const SWITCH: Record<Choice, 'listed' | 'collegeEmail'> = { directory: 'listed', college_email: 'collegeEmail' };

type Source = IConsentRecord['source'];
export type Choices = Record<Choice, boolean>;

const entry = (user: string, campus: string, purpose: Purpose, granted: boolean, source: Source, language: Language = WRITTEN_IN) => ({
  user, campus, purpose, granted, source, language, version: PURPOSES[purpose].version,
});

/** What someone agreed to on joining, including what they were offered and left off. */
export async function recordJoining(user: string, campus: string, choices: Choices, language: Language): Promise<void> {
  await ConsentRecord.insertMany(
    [entry(user, campus, 'terms', true, 'join', language), ...CHOICE_IDS.map((id) => entry(user, campus, id, choices[id], 'join', language))]
  );
  await AlumniProfile.updateOne({ user, campus }, { $set: switches(choices) });
  if (choices.college_email) await welcomeBack(user, campus);
}

/** Saying yes undoes an earlier no. It cannot undo a bounce or a complaint: the mailbox or its owner has spoken. */
async function welcomeBack(userId: string, campus: string): Promise<void> {
  const email = (await User.findById(userId).select('email').lean())?.email;
  if (email) await MailSuppression.deleteOne({ campus, email, reason: { $in: ['unsubscribed', 'left', 'not_theirs'] } });
}

export const switches = (choices: Choices) => Object.fromEntries(CHOICE_IDS.map((id) => [SWITCH[id], choices[id]]));

/** Puts a yes or no on record, for things whose switch is kept somewhere other than the profile. */
export async function recordChoice(user: string, campus: string, purpose: Exclude<Purpose, 'terms' | Choice>, granted: boolean): Promise<void> {
  await ConsentRecord.create(entry(user, campus, purpose, granted, 'settings'));
}

/** Someone changing their mind. The switch and the record of it are always written together. */
export async function choose(user: string, campus: string, choice: Choice, granted: boolean, source: Source): Promise<void> {
  const changed = await AlumniProfile.updateOne(
    { user, campus, [SWITCH[choice]]: { $ne: granted } },
    { $set: { [SWITCH[choice]]: granted } }
  );
  if (changed.modifiedCount === 0) return;
  await ConsentRecord.create(entry(user, campus, choice, granted, source));
  if (choice === 'college_email' && granted) await welcomeBack(user, campus);
}

export async function consentHistory(user: string, campus: string) {
  const rows = await ConsentRecord.find({ user, campus }).sort({ createdAt: -1 }).limit(100).lean();
  return rows.map(({ purpose, version, language, granted, source, createdAt }) => ({ purpose, label: PURPOSES[purpose].label, version, language, granted, source, at: createdAt }));
}
