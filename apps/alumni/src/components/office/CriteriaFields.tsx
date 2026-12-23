'use client';

import { criteriaSchema, type Criteria } from '@campus/core/alumni/criteria';
import { Input } from '@campus/ui/Field';
import styles from '@/app/(app)/app.module.css';

export type CriteriaText = Record<keyof Criteria, string>;
export const EVERYONE: CriteriaText = { gradFrom: '', gradTo: '', programme: '', city: '', industry: '', employer: '' };
export const toText = (criteria: Criteria): CriteriaText => ({ ...EVERYONE, ...Object.fromEntries(Object.entries(criteria).map(([key, value]) => [key, String(value ?? '')])) });

/** What has been typed so far, as something that can be asked for. A half-typed year is not used until it is one. */
export function toCriteria(text: CriteriaText): Criteria {
  const parsed = Object.entries(text).flatMap(([key, value]) => {
    if (!value.trim()) return [];
    const field = criteriaSchema.shape[key as keyof Criteria].safeParse(value);
    return field.success ? [[key, field.data]] : [];
  });
  return Object.fromEntries(parsed);
}

const FIELDS: ReadonlyArray<[keyof Criteria, string, string]> = [
  ['gradFrom', 'Graduated from', '2010'], ['gradTo', 'Graduated to', '2015'], ['programme', 'Programme', 'MBA'],
  ['city', 'City', 'Pune'], ['industry', 'Industry', 'Banking'], ['employer', 'Employer', 'Infosys'],
];

export default function CriteriaFields({ value, onChange }: { value: CriteriaText; onChange: (value: CriteriaText) => void }) {
  return (
    <div className={styles.columns}>
      {FIELDS.map(([field, label, placeholder]) => (
        <Input key={field} label={label} placeholder={placeholder} inputMode={field.startsWith('grad') ? 'numeric' : undefined} maxLength={field.startsWith('grad') ? 4 : 80} value={value[field]} onChange={(event) => onChange({ ...value, [field]: event.target.value })} />
      ))}
    </div>
  );
}
