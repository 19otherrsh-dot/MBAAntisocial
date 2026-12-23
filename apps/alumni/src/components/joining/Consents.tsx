'use client';

import Link from 'next/link';
import { CHOICE_IDS, PURPOSES, type Choice } from '@campus/core/alumni/purposes';
import { Checkbox } from '@campus/ui/Field';

export interface Agreed {
  terms: boolean;
  choices: Record<Choice, boolean>;
}
/** Nothing is ticked for anyone. */
export const NOTHING_AGREED: Agreed = { terms: false, choices: Object.fromEntries(CHOICE_IDS.map((id) => [id, false])) as Record<Choice, boolean> };

export default function Consents({ value, onChange, error }: { value: Agreed; onChange: (value: Agreed) => void; error?: string }) {
  return (
    <>
      <Checkbox
        checked={value.terms}
        onChange={(terms) => onChange({ ...value, terms })}
        error={error}
        label={<>I agree to the <Link href="/legal/terms" target="_blank">terms</Link> and the <Link href="/legal/privacy" target="_blank">privacy notice</Link></>}
      />
      {CHOICE_IDS.map((id) => (
        <Checkbox key={id} checked={value.choices[id]} onChange={(on) => onChange({ ...value, choices: { ...value.choices, [id]: on } })} label={PURPOSES[id].label} hint={PURPOSES[id].detail} />
      ))}
    </>
  );
}
