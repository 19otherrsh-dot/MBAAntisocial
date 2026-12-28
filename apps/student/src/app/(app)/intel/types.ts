import type { HelpGiven } from '@campus/core/reputation/levels';
import { type RoundType, type RoleTrack, type QuestionDifficulty } from '@campus/core/constants';

interface Contributor {
  _id: string;
  name: string;
  image?: string;
  year?: number;
  batch?: string;
}

export interface Question {
  _id: string;
  company: string;
  role: string;
  track: RoleTrack;
  roundType: RoundType;
  question: string;
  guidance: string;
  difficulty: QuestionDifficulty;
  tags: string[];
  askedAt: string;
  anonymous: boolean;
  verified: boolean;
  upvoteCount: number;
  hasUpvoted: boolean;
  isOwn: boolean;
  dated: boolean;
  contributor: Contributor | null;
  help?: HelpGiven;
  createdAt: string;
}

export interface IntelResponse {
  questions: Question[];
  companies: Array<{ key: string; company: string; count: number }>;
  /** The whole bank, whatever is picked. */
  total: number;
  pagination: { page: number; hasMore: boolean };
}
