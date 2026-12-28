import type { ReportTarget, Resolution } from '@campus/core/models/Report';

const ABOUT = /^About /;

/** What each kind of thing is called in the queue. */
export const TARGET_LABEL: Record<ReportTarget, string> = {
  post: 'Post', comment: 'Reply', resource: 'Resource', user: 'Person', whisper: 'Whisper', practice: 'Practice topic', practice_note: 'Practice feedback', deck: 'Flashcard deck', split: 'Cost split', ai: 'AI answer',
};

/** "Post by Tanvi Rao", "Whisper about Prof. Mehta", "Person". */
export const thingOf = (type: ReportTarget, subject: string): string =>
  !subject || type === 'user' || type === 'ai' ? TARGET_LABEL[type] : `${TARGET_LABEL[type]} ${ABOUT.test(subject) ? subject.replace(ABOUT, 'about ') : `by ${subject}`}`;

interface DecisionWords {
  title: string;
  description: string;
  confirm: string;
  /** What was done, for the list of what has been decided. */
  done: string;
}
export const DECISIONS: Record<Resolution, DecisionWords> = {
  hide_content: {
    title: 'Hide this?',
    description: 'Nobody but whoever wrote it sees it any more. They are told, and can ask for a second look. You can put it back under Decided.',
    confirm: 'Hide it',
    done: 'Hidden',
  },
  suspend_user: {
    title: 'Suspend this account?',
    description: 'They are signed out at once and cannot sign back in until an admin restores the account. For a person, not for one bad post.',
    confirm: 'Suspend',
    done: 'Suspended',
  },
  dismiss: {
    title: 'Leave it as it is?',
    description: 'Nothing changes. Whoever reported it is told that a moderator looked.',
    confirm: 'Leave it',
    done: 'Left as it was',
  },
};
