import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { readInvoice, type InvoiceReader, type InvoiceView } from '../payments/invoices';
import { hasStepUp } from '../security/two-factor';
import { readProforma } from './buy';
import { PLATFORM } from './platform';

/** Everyone someone may read an invoice as. Their own need nothing more; other people's need two-step verification, passed lately. */
async function readersFor(actor: Actor): Promise<InvoiceReader[]> {
  const elevated = (actor.isAlumniOffice || actor.isAdmin || actor.isOperator) && (await hasStepUp(actor.id, actor.sid));
  return [
    { payer: actor.id },
    ...(elevated && actor.isAlumniOffice ? [{ office: actor.campus }] : []),
    ...(elevated && actor.isAdmin ? [{ billedTo: actor.campus }] : []),
    ...(elevated && actor.isOperator ? [{ office: PLATFORM }] : []),
  ];
}

export async function paperFor(actor: Actor, id: string): Promise<InvoiceView> {
  for (const reader of await readersFor(actor)) {
    const invoice = await readInvoice(reader, id).catch((error) => {
      if (error instanceof ApiError) return null;
      throw error;
    });
    if (invoice) return invoice;
  }
  throw ApiError.notFound('There is no such invoice.');
}

export async function billFor(actor: Actor, id: string) {
  if (!(actor.isAdmin || actor.isOperator) || !(await hasStepUp(actor.id, actor.sid))) throw ApiError.notFound('There is no such bill.');
  return readProforma(actor.isOperator ? 'platform' : { billedTo: actor.campus }, id);
}
