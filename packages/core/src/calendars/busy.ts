import type { Interval } from '../sessions/times';
import { accessTo } from './connections';

const PATIENCE_MS = 4_000;

/**
 * When someone's own calendar says they are busy. Empty when they have not
 * connected one, or it cannot be reached: a slow Google must never stop a
 * booking. What the time is taken up with is never read.
 */
export async function busyBetween(userId: string, from: Date, to: Date): Promise<Interval[]> {
  let timer: NodeJS.Timeout | undefined;
  const look = async () => {
    const access = await accessTo(userId);
    return access ? access.provider.busy(access.accessToken, from, to) : [];
  };
  try {
    return await Promise.race([look(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('too slow')), PATIENCE_MS); })]);
  } catch (error) {
    console.error('[calendar] could not read busy times:', String(error));
    return [];
  } finally {
    clearTimeout(timer);
  }
}
