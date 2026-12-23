import { ok } from '@campus/core/api/handler';
import { doorList, doorSchema, recordDoor } from '@campus/core/events/checkin';
import { organiserRoute } from '@/lib/organiser';

/** The guest list, for a phone to take to the door. */
export const GET = organiserRoute({}, async ({ organiser, params }) => ok(await doorList(organiser, params.id)));
/** What the phone has noted since. Answers with the list as it now stands, so doors learn from each other. */
export const POST = organiserRoute({ body: doorSchema }, async ({ organiser, params, body }) => ok(await recordDoor(organiser, params.id, body)));
