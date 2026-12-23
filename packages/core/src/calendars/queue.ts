import { after } from 'next/server';
import { drain, enqueue } from '../jobs/queue';
import { CalendarConnection, CalendarEntry } from '../models/CalendarConnection';
import InterviewSlot from '../models/InterviewSlot';

export const CALENDAR_JOB = 'calendar.sync';

/**
 * Asks for a session to be brought up to date in both people's calendars. Safe
 * to call any number of times: the job reads how things stand when it runs.
 */
export async function queueCalendarSync(slotId: string): Promise<void> {
  const slot = await InterviewSlot.findById(slotId).select('mentor bookedBy').lean();
  const concerns = (await CalendarEntry.exists({ slot: slotId })) ?? (slot && (await CalendarConnection.exists({ user: { $in: [slot.mentor, slot.bookedBy].filter((id) => id !== undefined) }, brokenAt: { $exists: false } })));
  if (!concerns) return;
  await enqueue({ type: CALENDAR_JOB, payload: { slotId } });
  try {
    // Straight after the reply. The hourly run is there for when this fails.
    after(async () => {
      const { calendarHandler } = await import('./job');
      await drain([calendarHandler], 25_000);
    });
  } catch {
    // Not in a web request, so whatever is running this has its own way of working through jobs.
  }
}
