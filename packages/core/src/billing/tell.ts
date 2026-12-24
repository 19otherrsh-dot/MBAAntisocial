import { institutes } from '../institutes/directory';
import type { AppId } from '../models/Institute';
import User from '../models/User';
import { notifyMany, type NotifyInput } from '../notifications';

/** Where a college's admins look after its plan, in whichever app it has. */
const PLACE: Record<AppId, string> = { student: '/admin?tab=plan', alumni: '/office/plan' };

export async function toAdmins(campus: string, { title, body }: { title: string; body: string }): Promise<NotifyInput[]> {
  const [admins, institute] = await Promise.all([User.find({ memberships: { $elemMatch: { campus, role: 'admin', suspendedAt: { $exists: false } } } }).select('_id').limit(50).lean(), institutes.byKey(campus)]);
  const app: AppId = institute?.apps.student === false ? 'alumni' : 'student';
  return admins.map(({ _id }) => ({ user: _id, kind: 'college_plan', app, href: PLACE[app], title, body }));
}
export const tellAdmins = async (campus: string, message: { title: string; body: string }) => notifyMany(await toAdmins(campus, message));
