import { route, ok, created } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { busyBetween } from '@campus/core/calendars/busy';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import User from '@campus/core/models/User';
import { listSessions } from '@campus/core/sessions/list';
import { assertNoMentorConflict } from '@campus/core/sessions/rules';
import { serialiseSlot } from '@campus/core/sessions/serialise';
import { populated } from '@campus/core/sessions/service';
import { createSlotSchema, slotQuerySchema } from '@/lib/validation';

/** Lists sessions: open to book, booked, or hosted. */
export const GET = route({ query: slotQuerySchema }, async ({ actor, query }) => ok(await listSessions(actor, query)));

/** Publishes a new availability slot. */
export const POST = route(
  { body: createSlotSchema, requireMentor: true, rateLimit: 'write' },
  async ({ actor, body }) => {
    const mentor = await User.findById(actor.id).select('mentorProfile').lean();
    if (!mentor) throw ApiError.notFound('Your account could not be loaded.');

    if (!mentor.mentorProfile?.acceptingBookings) {
      throw ApiError.unprocessable('Turn on "accepting bookings" in your profile before publishing slots.');
    }
    const offers = mentor.mentorProfile.offers ?? [];
    if (offers.length > 0 && !offers.includes(body.sessionType)) {
      throw ApiError.unprocessable('You have not listed that session type on your profile.');
    }
    await assertNoMentorConflict(actor.id, body.startAt, body.endAt);

    const slot = await InterviewSlot.create({ ...body, mentor: actor.id, campus: actor.campus, status: 'available' });
    // Said, not refused: what is in their calendar may well be this very slot.
    const clashes = (await busyBetween(actor.id, body.startAt, body.endAt)).length > 0;
    return created({ slot: serialiseSlot((await populated(String(slot._id)))!, actor.id), clashes });
  }
);
