import { cookies } from 'next/headers';
import { ApiError } from '../api/errors';
import { ACTIVE_COLLEGE_COOKIE, resolveActor, type Actor } from '../api/handler';
import { auth } from '../auth';
import User from '../models/User';
import connectDB from '../mongodb';
import { collegesOf } from './colleges';

export type Viewer =
  | { status: 'member'; actor: Actor; colleges: Awaited<ReturnType<typeof collegesOf>> }
  /** Signed out, or signed out elsewhere since this page was last opened. */
  | { status: 'signed-out' }
  /** A real account, with nothing to open in this app. */
  | { status: 'no-college'; reason: string };

/** Who is looking at a server-rendered page. The same checks as an API request, by the same code. */
export async function currentViewer(): Promise<Viewer> {
  const session = await auth();
  if (!session?.user?.id) return { status: 'signed-out' };
  await connectDB();
  try {
    const { id, authAt, sid } = session.user;
    const actor = await resolveActor(id, authAt, sid, (await cookies()).get(ACTIVE_COLLEGE_COOKIE)?.value);
    const user = await User.findById(id).select('campus batch portal course department years year senior role memberships').lean();
    return { status: 'member', actor, colleges: await collegesOf(user!, actor) };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return error.status === 401 ? { status: 'signed-out' } : { status: 'no-college', reason: error.message };
  }
}
