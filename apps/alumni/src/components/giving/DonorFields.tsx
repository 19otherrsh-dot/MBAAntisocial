'use client';

import type { DonorInput, RememberedDonor } from '@campus/core/giving/donor';
import { DONOR_ID_META, DONOR_IDS, LAW, maskId, type DonorIdType } from '@campus/core/giving/law';
import { Checkbox, Input, Select, Switch } from '@campus/ui/Field';
import styles from '@/app/(app)/app.module.css';
import Choice from './Choice';

/** What the form holds. Citizenship starts out unanswered, because guessing it could put money in the wrong account. */
export type DonorDraft = Omit<DonorInput, 'citizen'> & { citizen: boolean | null };
export const startDonor = (name: string, last: RememberedDonor | null): DonorDraft => ({
  name: last?.name || name, citizen: last?.citizen ?? null, claim: Boolean(last?.idTail), idType: last?.idType ?? 'pan', id: '', keepId: Boolean(last?.idTail),
  address: last?.address ?? '', city: last?.city ?? '', state: last?.state ?? '', country: last?.country ?? 'India', pin: last?.pin ?? '',
});

interface Props {
  value: DonorDraft;
  onChange: (value: DonorDraft) => void;
  errors: Record<string, string>;
  last: RememberedDonor | null;
  /** Whether the college can give a tax certificate at all. */
  deduct: boolean;
  /** Whether it is the donor filling this in, or the office for them. */
  own?: boolean;
  /** For adding tax details later, when who they are has been settled. */
  settled?: boolean;
}

const YES_NO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] as const;

export default function DonorFields({ value, onChange, errors, last, deduct, own = true, settled = false }: Props) {
  const set = (change: Partial<DonorDraft>) => onChange({ ...value, ...change });
  const bind = (field: 'name' | 'address' | 'city' | 'state' | 'country' | 'pin' | 'id') => ({ value: value[field], onChange: (event: { target: { value: string } }) => set({ [field]: event.target.value }), error: errors[`donor.${field}`] ?? errors[field] });
  const foreign = value.citizen === false;
  const full = value.claim || foreign;
  const canKeep = Boolean(last?.idTail) && last!.idType === value.idType;
  return (
    <>
      {!settled && (
        <Choice
          label={own ? 'Are you an Indian citizen?' : 'Is the donor an Indian citizen?'} hint="The law goes by citizenship, not by where someone lives. An OCI card is not citizenship."
          value={value.citizen === null ? null : value.citizen ? 'yes' : 'no'} onChange={(answer) => set({ citizen: answer === 'yes', ...(answer === 'no' && value.idType === 'pan' ? { idType: 'passport', keepId: false } : {}) })}
          options={YES_NO} error={errors['donor.citizen'] ?? errors.citizen}
        />
      )}
      <Input label={own ? 'Your full name' : 'Donor’s name'} maxLength={120} autoComplete={own ? 'name' : 'off'} hint="As on tax records. It goes on the receipt." {...bind('name')} />
      {!foreign && !settled && (deduct
        ? <Switch checked={value.claim} onChange={(claim) => set({ claim })} label={own ? 'I want a certificate for a tax deduction' : 'They want a certificate for a tax deduction'} hint={`For section ${LAW.section}, which was ${LAW.was}. The law asks for a tax number and an address.`} />
        : <Checkbox checked={value.claim} onChange={(claim) => set({ claim })} label="Add a tax number and address to the receipt" />)}
      {full && (
        <>
          <Select label="Which number" value={value.idType} onChange={(event) => set({ idType: event.target.value as DonorIdType, keepId: false })} options={DONOR_IDS.map((id) => ({ value: id, label: DONOR_ID_META[id].label }))} />
          {canKeep && <Checkbox checked={value.keepId} onChange={(keepId) => set({ keepId })} label={`Use the one from last time, ${maskId(last!.idTail)}`} />}
          {!(canKeep && value.keepId) && <Input label={DONOR_ID_META[value.idType].label} autoComplete="off" spellCheck={false} maxLength={40} hint={`${DONOR_ID_META[value.idType].hint} Kept sealed.`} {...bind('id')} />}
          <Input label="Address" maxLength={200} autoComplete={own ? 'street-address' : 'off'} {...bind('address')} />
          <div className={styles.two}>
            <Input label="Town or city" maxLength={80} {...bind('city')} />
            <Input label="State" optional maxLength={80} {...bind('state')} />
            <Input label="PIN or postal code" optional maxLength={12} {...bind('pin')} />
            <Input label="Country" maxLength={80} {...bind('country')} />
          </div>
        </>
      )}
    </>
  );
}
