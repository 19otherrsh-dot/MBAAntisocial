import type { RoleTrack, RoundType, SessionType, UserRole, ApplicationStage, QuestionDifficulty, VisitKind } from '@campus/core/constants';
import type { Band } from '@campus/core/money';

/** `/api/companies/[key]` as the browser receives it. Each section reads only its own slice. */
export interface CompanyHub {
  key: string;
  name: string;
  questions: {
    total: number;
    rounds: Array<{ type: RoundType; count: number }>;
    items: Array<{
      _id: string;
      role: string;
      question: string;
      roundType: RoundType;
      difficulty: QuestionDifficulty;
      askedAt: string;
      upvoteCount: number;
      verified: boolean;
    }>;
  };
  offers: {
    total: number;
    averageBase: number | null;
    minCohort: number;
    items: Array<{
      _id: string;
      role: string;
      location: string;
      offerType: 'internship' | 'full_time';
      baseBand: Band;
      reportedMonth: string;
    }>;
  };
  contacts: Array<{ _id: string; name: string; role: string; lastContactedAt: string }>;
  mentors: Array<{
    _id: string;
    name: string;
    image: string;
    role: UserRole;
    headline: string;
    rating: number | null;
    openSlots: number;
    nextSlot: { startAt: string; sessionType: SessionType } | null;
  }>;
  opportunities: Array<{ _id: string; title: string; kind: 'opportunity' | 'competition'; closesAt: string | null; href: string }>;
  pipeline: Array<{
    _id: string;
    role: string;
    stage: ApplicationStage;
    track: RoleTrack;
    rounds: Array<{ _id: string; type: RoundType; label: string; scheduledAt: string | null; outcome: string }>;
  }>;
  visits: Array<{ _id: string; kind: VisitKind; startsAt: string; venue: string; note: string; cancelled: boolean }>;
}
