import type { PersonalData } from '../account/personal-data';
import { CalendarConnection } from '../models/CalendarConnection';
import { disconnect } from './connections';

export const CALENDAR_DATA: PersonalData = {
  // Which calendar, and since when. The key to it is a credential, not information, and is never selected.
  collect: async ({ id }) => ({ connectedCalendar: await CalendarConnection.findOne({ user: id }).lean() }),
  erase: async ({ id }) => disconnect(String(id)),
};
