import type { Actor } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { COMPANY_SOURCES, type CompanySections } from './sources';

export type CompanyHub = { key: string; name: string } & CompanySections;

/** The spelling to show: the placement office's, then the batch's, then the reader's own. */
function displayName(sections: CompanySections): string | null {
  return (
    sections.visits[0]?.company ??
    sections.questions.items[0]?.company ??
    sections.offers.items[0]?.company ??
    sections.pipeline[0]?.company ??
    sections.contacts[0]?.company ??
    null
  );
}

/** Everything one campus — and the reader — knows about one company. */
export async function companyHub(actor: Actor, key: string, now: Date = new Date()): Promise<CompanyHub> {
  const names = Object.keys(COMPANY_SOURCES) as Array<keyof CompanySections>;
  const loaded = await Promise.all(names.map((name) => COMPANY_SOURCES[name].load({ actor, key, now })));
  const sections = Object.fromEntries(names.map((name, index) => [name, loaded[index]])) as unknown as CompanySections;

  const name = displayName(sections);
  if (!name) throw ApiError.notFound('Nobody on your campus has added anything about this company yet.');
  return { key, name, ...sections };
}
