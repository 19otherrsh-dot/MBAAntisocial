import { notFound, redirect } from 'next/navigation';
import { ApiError } from '@campus/core/api/errors';
import { currentViewer } from '@campus/core/membership/viewer';
import { memberOf, type Member } from './member';

/** For pages the server fills in: whoever is looking, as a member. Anyone else is sent where they can become one. */
export async function pageMember(): Promise<Member> {
  const viewer = await currentViewer();
  if (viewer.status === 'signed-out') redirect('/login');
  if (viewer.status !== 'member') redirect('/home');
  return memberOf(viewer.actor).catch(() => redirect('/home'));
}

/** What is not there, or not theirs, is a page that does not exist. */
export async function orNotFound<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof ApiError || (error as Error).name === 'CastError') notFound();
    throw error;
  }
}
