import { ok, route } from '@campus/core/api/handler';
import { listPayments, paymentsQuery } from '@campus/core/payments/office';

export const GET = route({ requireAlumniOffice: true, query: paymentsQuery }, async ({ actor, query }) => ok(await listPayments(actor.campus, query)));
