import { route, ok } from '@campus/core/api/handler';
import { companyDirectory } from '@/lib/companies/directory';

export const GET = route({}, async ({ actor }) => ok({ companies: await companyDirectory(actor) }));
