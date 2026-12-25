'use client';

import { EVERY_PORTAL, portalOf, type PortalId } from '@campus/core/portals';
import { isSenior, LONGEST_COURSE, yearName, type Studies } from '@campus/core/portals/studies';
import { Input, Select } from '../Field';
import { useSay } from '../Words';
import styles from './portals.module.css';

const OTHER = 'other';

/** Where a new person starts: the first course of a field, first year. */
export function beginIn(portal: PortalId): Studies {
  const [first] = portalOf(portal).courses;
  return { portal, course: first.name, department: '', years: first.years, year: 1 };
}

interface StudiesFieldsProps {
  /** Null until a field is picked, since a guess would be left standing. */
  value: Studies | null;
  onChange: (value: Studies) => void;
  errors?: Record<string, string>;
  /** For someone who has finished, who is in no year. */
  finished?: boolean;
}

/** What someone studies. The field decides which portal they get, so it is asked first and explained. */
export default function StudiesFields({ value, onChange, errors = {}, finished }: StudiesFieldsProps) {
  const say = useSay();
  const pickField = (
    <Select
      label={say('What do you study?')} name="portal" required value={value?.portal ?? ''} hint={value ? portalOf(value.portal).forWhom : undefined} error={errors['studies.portal'] ?? errors.studies}
      placeholder={say('Choose your field')} onChange={(event) => onChange(beginIn(event.target.value as PortalId))}
      options={EVERY_PORTAL.map(({ id, name }) => ({ value: id, label: say(name) }))}
    />
  );
  if (!value) return pickField;
  const portal = portalOf(value.portal);
  const known = portal.courses.some((course) => course.name === value.course);
  const set = (change: Partial<Studies>) => onChange({ ...value, ...change });
  const pickCourse = (name: string) => {
    const course = portal.courses.find((each) => each.name === name);
    set(course ? { course: course.name, years: course.years, year: Math.min(value.year, course.years) } : { course: '' });
  };
  return (
    <>
      {pickField}
      <div className={styles.pair}>
        <Select
          label={say('Course')} name="course" value={known ? value.course : OTHER} onChange={(event) => pickCourse(event.target.value)}
          options={[...portal.courses.map(({ name }) => ({ value: name, label: name })), { value: OTHER, label: say('Another course') }]}
        />
        {!finished && (
          <Select
            label={say('Year')} name="year" value={String(value.year)} error={errors['studies.year']}
            hint={isSenior(value) ? say('You can host sessions for juniors.') : undefined}
            onChange={(event) => set({ year: Number(event.target.value) })}
            options={Array.from({ length: value.years }, (_, index) => ({ value: String(index + 1), label: say(yearName(index + 1)) }))}
          />
        )}
      </div>
      {!known && (
        <div className={styles.pair}>
          <Input label={say('Its name')} name="courseName" maxLength={60} value={value.course} error={errors['studies.course']} onChange={(event) => set({ course: event.target.value })} />
          <Select
            label={say('How long it takes')} value={String(value.years)} onChange={(event) => set({ years: Number(event.target.value), year: Math.min(value.year, Number(event.target.value)) })}
            options={Array.from({ length: LONGEST_COURSE }, (_, index) => ({ value: String(index + 1), label: index === 0 ? say('One year') : say('{count} years', { count: index + 1 }) }))}
          />
        </div>
      )}
      <Select
        label={say('Department')} name="department" optional value={value.department} onChange={(event) => set({ department: event.target.value })}
        options={[{ value: '', label: say('Not listed, or not yet') }, ...portal.departments.map((name) => ({ value: name, label: name }))]}
      />
    </>
  );
}
