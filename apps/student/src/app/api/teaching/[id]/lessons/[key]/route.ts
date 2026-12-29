import { ok, route } from '@campus/core/api/handler';
import { deleteLesson, saveLesson } from '@campus/core/lessons/college';
import { lessonSchema } from '@campus/core/lessons/write';
import { objectId } from '@campus/core/routes/schemas';

export const PUT = route({ requireStaff: true, body: lessonSchema, rateLimit: 'lessons' }, async ({ actor, params, body }) => {
  await saveLesson(actor, objectId.parse(params.id), params.key, body);
  return ok({ done: true });
});

export const DELETE = route({ requireStaff: true, rateLimit: 'write' }, async ({ actor, params }) => {
  await deleteLesson(actor, objectId.parse(params.id), params.key);
  return ok({ done: true });
});
