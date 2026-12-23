import { z } from 'zod';
import { route, ok } from '@campus/core/api/handler';
import { companyKeyOf } from '@campus/core/company';
import { companyHub } from '@/lib/companies/hub';

const keySchema = z.string().max(160).transform(companyKeyOf).pipe(z.string().min(1));

/** One company, from every source. The path takes a key or a typed name. */
export const GET = route({}, async ({ actor, params }) =>
  ok(await companyHub(actor, keySchema.parse(params.key)))
);
