import { z } from 'zod';
import type { Donor } from '../models/Giving';
import { open, seal } from '../security/secret-box';
import { cleanId, DONOR_ID_META, DONOR_IDS, type DonorIdType } from './law';

/** What a donor tells the college about themselves. */
const text = (max: number) => z.string().trim().max(max).default('');
export const donorSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name as it is on your tax records.').max(120),
    /** Asked outright, never guessed from where someone lives: the law goes by citizenship. */
    citizen: z.boolean({ message: 'Choose one.' }),
    /** Whether they want the certificate for a tax deduction. */
    claim: z.boolean().default(false),
    idType: z.enum(DONOR_IDS).default('pan'),
    id: text(40),
    /** Use the number from last time. The browser only ever has the end of it. */
    keepId: z.boolean().default(false),
    address: text(200), city: text(80), state: text(80), country: z.string().trim().max(80).default('India'), pin: text(12),
  })
  .superRefine((donor, context) => {
    const need = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message });
    // A foreign gift has to say who it is from, whatever the donor wants to claim.
    if (!donor.claim && donor.citizen) return;
    if (!donor.keepId && !DONOR_ID_META[donor.idType].shape.test(cleanId(donor.id))) need('id', `That does not look like a ${DONOR_ID_META[donor.idType].label.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase())}. ${DONOR_ID_META[donor.idType].hint}`);
    if (!donor.address) need('address', 'Enter your address.');
    if (!donor.city) need('city', 'Enter your town or city.');
    if (!donor.country) need('country', 'Enter your country.');
  });
export type DonorInput = z.infer<typeof donorSchema>;

type SealedId = Pick<Donor, 'idType' | 'idSealed' | 'idTail'>;
export function toDonor({ id, idType, keepId, claim, ...rest }: DonorInput, email: string, lastTime?: SealedId): Donor {
  const blank = { ...rest, email, idTail: '' };
  if (!claim && rest.citizen) return blank;
  if (keepId) return lastTime?.idSealed ? { ...blank, idType: lastTime.idType, idSealed: lastTime.idSealed, idTail: lastTime.idTail } : blank;
  const number = cleanId(id);
  return number ? { ...blank, idType, idSealed: seal(number), idTail: number.slice(-4) } : blank;
}

/** The whole number, for the statement to the tax department and for the donor's own copy of their data. */
export const openId = (donor: Pick<Donor, 'idSealed'>): string => (donor.idSealed ? (open(donor.idSealed) ?? '') : '');
export const withoutId = <T extends Donor>({ idSealed, ...donor }: T) => {
  void idSealed;
  return donor;
};
/** To fill the form in with next time. The number itself is never sent back to a browser. */
export const recall = (donor: Donor) => ({ name: donor.name, citizen: donor.citizen, address: donor.address, city: donor.city, state: donor.state, country: donor.country, pin: donor.pin, idType: (donor.idType ?? 'pan') as DonorIdType, idTail: donor.idTail });
export type RememberedDonor = ReturnType<typeof recall>;
