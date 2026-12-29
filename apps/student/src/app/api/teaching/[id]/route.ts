import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { addLesson, changeUnit, deleteUnit, orderLessons, orderSchema, publish, unitPage } from '@campus/core/lessons/college';
import { lessonSchema, unitSchema } from '@campus/core/lessons/write';
import { objectId } from '@campus/core/routes/schemas';

const DONE = { done: true };

export const GET = route({ requireStaff: true }, async ({ actor, params }) => ok(await unitPage(actor.campus, objectId.parse(params.id))));

/** A new lesson, which begins as a name. */
export const POST = route({ requireStaff: true, body: lessonSchema.pick({ title: true }), rateLimit: 'write' }, async ({ actor, params, body }) => created(await addLesson(actor, objectId.parse(params.id), body)));

export const PUT = route({ requireStaff: true, body: unitSchema, rateLimit: 'write' }, async ({ actor, params, body }) => {
  await changeUnit(actor, objectId.parse(params.id), body);
  return ok(DONE);
});

/** Out or not, or its lessons in another order. */
export const PATCH = route({ requireStaff: true, body: z.union([z.object({ live: z.boolean() }), orderSchema]), rateLimit: 'write' }, async ({ actor, params, body }) => {
  const id = objectId.parse(params.id);
  await ('live' in body ? publish(actor, id, body.live) : orderLessons(actor, id, body));
  return ok(DONE);
});

export const DELETE = route({ requireStaff: true, rateLimit: 'write' }, async ({ actor, params }) => {
  await deleteUnit(actor, objectId.parse(params.id));
  return ok(DONE);
});
