'use client';

import Link from 'next/link';
import { CHOICE_IDS, PURPOSES, type Choice } from '@campus/core/alumni/purposes';
import { Checkbox } from '@campus/ui/Field';
import { rich, useSay } from '@campus/ui/Words';

export interface Agreed {
  terms: boolean;
  choices: Record<Choice, boolean>;
}
/** Nothing is ticked for anyone. */
export const NOTHING_AGREED: Agreed = { terms: false, choices: Object.fromEntries(CHOICE_IDS.map((id) => [id, false])) as Record<Choice, boolean> };

export default function Consents({ value, onChange, error }: { value: Agreed; onChange: (value: Agreed) => void; error?: string }) {
  const say = useSay();
  return (
    <>
      <Checkbox
        checked={value.terms}
        onChange={(terms) => onChange({ ...value, terms })}
        error={error}
        label={rich(say('I agree to the <terms>terms</terms> and the <privacy>privacy notice</privacy>'), { terms: (words) => <Link href="/legal/terms" target="_blank">{words}</Link>, privacy: (words) => <Link href="/legal/privacy" target="_blank">{words}</Link> })}
      />
      {CHOICE_IDS.map((id) => (
        <Checkbox key={id} checked={value.choices[id]} onChange={(on) => onChange({ ...value, choices: { ...value.choices, [id]: on } })} label={say(PURPOSES[id].label)} hint={say(PURPOSES[id].detail)} />
      ))}
    </>
  );
}
