import { route, ok } from '@/lib/api/handler';
import { companyDirectory } from '@/lib/companies/directory';

export const GET = route({}, async ({ actor }) => ok({ companies: await companyDirectory(actor) }));
