import type { PostCategory, ReactionKind } from '@campus/core/constants';
import type { PostAudience } from '@campus/core/models/Post';
import type { PortalId } from '@campus/core/portals';
import { studiesLine } from '@campus/core/portals/studies';

export interface Author {
  _id: string;
  name: string;
  image?: string;
  year?: number;
  course?: string;
  senior?: boolean;
  campus?: string;
}
export interface Reply {
  _id: string;
  author: Author | null;
  content: string;
  markedUseful: boolean;
  createdAt: string;
}
export interface FeedPost {
  _id: string;
  author: Author | null;
  content: string;
  category: PostCategory;
  audience: PostAudience;
  portal: PortalId;
  links: string[];
  reactions: Record<ReactionKind, number>;
  myReactions: Record<ReactionKind, boolean>;
  commentCount: number;
  /** What the one who asked said had answered it. */
  answer: Reply | null;
  resolvedAt?: string;
  isOwn: boolean;
  createdAt: string;
}
export interface ReportTarget {
  type: 'post' | 'comment' | 'split';
  id: string;
  parent?: string;
}

/** "B.Tech, third year · NIT Somewhere". */
export const byline = (author: Author | null): string => (author?.year ? [studiesLine({ course: author.course, year: author.year }), author.campus].filter(Boolean).join(' · ') : '');
