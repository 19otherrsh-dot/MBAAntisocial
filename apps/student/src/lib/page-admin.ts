import { notFound, redirect } from 'next/navigation';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { currentViewer } from '@campus/core/membership/viewer';

/** For pages the server fills in for whoever looks after a college’s plan, or runs the platform. */
export async function pageAdmin(): Promise<Actor> {
  const viewer = await currentViewer();
  if (viewer.status === 'signed-out') redirect('/login');
  if (viewer.status !== 'member' || !(viewer.actor.isAdmin || viewer.actor.isOperator)) notFound();
  return viewer.actor;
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
