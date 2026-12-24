import type { Actor } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { reviewCv } from '@campus/core/cv/checks';
import { formatFor, versionOf } from '@campus/core/cv/service';
import { instituteFor } from '@campus/core/institutes/directory';
import { storeVersion, tidyName } from '@campus/core/referrals/cvs';
import { printCv } from './pdf';

async function print(actor: Actor, id: string) {
  const [{ content, version }, format, institute] = await Promise.all([versionOf(actor, id), formatFor(actor.campus), instituteFor(actor.campus)]);
  const printed = await printCv({ content, headline: version.headline, format, college: { name: institute.name, ...institute.branding } });
  return { ...printed, content, format, name: tidyName(`${content.contact.name} ${version.name}`) };
}

export async function downloadVersion(actor: Actor, id: string) {
  const { data, name } = await print(actor, id);
  return { data, name };
}

/** What a careful reader would say about one version. */
export async function reviewVersion(actor: Actor, id: string) {
  const { content, format, pages, unprintable } = await print(actor, id);
  return { pages, allowed: format.pages, notes: reviewCv({ content, format, pages, unprintable }) };
}

/**
 * Prints a version and keeps that copy to send with one request. What was sent
 * stays what was sent, however the CV changes afterwards.
 */
export async function versionToSend(actor: Actor, id: string): Promise<string> {
  const { content, data, name } = await print(actor, id);
  if (content.entries.length === 0) throw ApiError.unprocessable('Some fields need fixing.', { cv: 'That version is empty. Write your CV first.' });
  return storeVersion(actor, { name, data, version: id });
}
