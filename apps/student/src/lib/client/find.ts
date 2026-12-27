'use client';

import type { NavItem } from '@/components/layout/navigation';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { companyHref } from '@campus/core/company';

/** One line in quick find: what it is, and where it goes. */
export interface Found {
  id: string;
  label: string;
  hint?: string;
  href: string;
}

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Lower is better, and null is no match. What a page is called counts for more than what is said about it. */
function closeness({ label, hint = '', also = '' }: Pick<NavItem, 'label' | 'hint' | 'also'>, asked: string): number | null {
  const wanted = asked.toLowerCase();
  if (label.toLowerCase().startsWith(wanted)) return 0;
  const every = (text: string) => words(asked).every((word) => words(text).some((other) => other.startsWith(word)));
  if (every(label)) return 1;
  if (every(also)) return 2;
  return every(`${label} ${also} ${hint}`) ? 3 : null;
}

/** The pages that fit what was typed, closest first and otherwise in menu order. */
export function pagesFor(items: NavItem[], typed: string): NavItem[] {
  const asked = typed.trim();
  if (!asked) return items;
  return items
    .flatMap((item) => {
      const how = closeness(item, asked);
      return how === null ? [] : [{ item, how }];
    })
    .sort((a, b) => a.how - b.how)
    .map(({ item }) => item);
}

/** Short enough to match everything, so not worth asking the server about. */
const ENOUGH_TO_ASK = 3;
const EACH = 4;

interface Answers {
  companies: { companies: Array<{ key: string; name: string; questions: number; offers: number }> };
  questions: { questions: Array<{ _id: string; company: string; question: string }> };
  resources: { resources: Array<{ _id: string; title: string; course: string }> };
}

/** What the campus wrote down that fits: companies, interview questions and notes. */
export function useCampusFinds(typed: string): { groups: Array<{ label: string; found: Found[] }>; looking: boolean } {
  const asked = typed.trim();
  const settled = useDebounced(asked, 220);
  const asking = settled.length >= ENOUGH_TO_ASK && asked.length >= ENOUGH_TO_ASK;
  const query = { search: settled, limit: EACH };

  const companies = useApiQuery<Answers['companies']>(asking ? '/api/companies' : null);
  const questions = useApiQuery<Answers['questions']>(asking ? '/api/questions' : null, query);
  const resources = useApiQuery<Answers['resources']>(asking ? '/api/resources' : null, { ...query, mine: 'false' });

  if (!asking) return { groups: [], looking: asked.length >= ENOUGH_TO_ASK };

  const search = encodeURIComponent(settled);
  return {
    looking: asked !== settled || companies.loading || questions.loading || resources.loading,
    groups: [
      {
        label: 'Companies',
        found: (companies.data?.companies ?? [])
          .filter(({ name }) => name.toLowerCase().includes(settled.toLowerCase()))
          .slice(0, EACH)
          .map(({ key, name, questions: asked }) => ({ id: `company-${key}`, label: name, hint: asked ? `${asked} ${asked === 1 ? 'question' : 'questions'}` : undefined, href: companyHref(name) })),
      },
      {
        label: 'Interview questions',
        found: (questions.data?.questions ?? []).map(({ _id, question, company }) => ({ id: `question-${_id}`, label: question, hint: company, href: `/intel?search=${search}` })),
      },
      {
        label: 'Resources',
        found: (resources.data?.resources ?? []).map(({ _id, title, course }) => ({ id: `resource-${_id}`, label: title, hint: course, href: `/resources?search=${search}` })),
      },
    ].filter(({ found }) => found.length > 0),
  };
}
