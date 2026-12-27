import type { Types } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import { sharedFeedOf } from '@campus/core/feed/reach';
import Post, { type IPost } from '@campus/core/models/Post';
import { apartFrom, notBy } from '@campus/core/safety/blocks';

/** What the reader asked to see of what they may. */
export type Scope = 'all' | 'college' | 'portal';
type Reader = Pick<Actor, 'id' | 'campus' | 'portal'>;

export interface FeedAccess {
  /** Whether other colleges are in it. */
  open: boolean;
  apart: Types.ObjectId[];
  /**
   * The feed in parts that do not overlap: what is written here, and what is
   * written elsewhere for everyone. A page asks for each part newest first and
   * puts them together, which the database can do from an index. Asked for both
   * at once it sorts everything there is.
   */
  parts: Array<QueryFilter<IPost>>;
}

/**
 * What someone may read, and so may answer, react to and report: what was
 * written for their college, what was written for their field at their college,
 * and, while colleges share a feed, what was written for everyone.
 */
export async function feedFor(reader: Reader, scope: Scope = 'all'): Promise<FeedAccess> {
  const [apart, shared] = await Promise.all([apartFrom(reader.id), sharedFeedOf(reader.campus)]);
  const standing = { hiddenAt: { $exists: false }, heldAt: { $exists: false }, ...notBy(apart), ...(scope === 'portal' ? { portal: reader.portal } : {}) };
  const here: QueryFilter<IPost> = { campus: reader.campus, ...standing, $or: [{ audience: { $ne: 'portal' } }, { portal: reader.portal }, { author: reader.id }] };
  const elsewhere: QueryFilter<IPost> = { audience: 'everyone', campus: { $in: (shared ?? []).filter((campus) => campus !== reader.campus) }, ...standing };
  return { open: shared !== null, apart, parts: shared && scope !== 'college' ? [here, elsewhere] : [here] };
}

/** The post someone wants to do something with, if they may read it. */
export const readablePost = async (reader: Reader, id: string) => Post.findOne({ $and: [{ _id: id }, { $or: (await feedFor(reader)).parts }] }).lean<IPost>();
