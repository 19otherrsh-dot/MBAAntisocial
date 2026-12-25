'use client';

import ReportButton from '../report/ReportButton';

/** The most of an answer a moderator is sent. */
const MOST = 4000;

/** For an answer from the AI that is wrong, unfair or unpleasant. Sends that answer, and nothing the student wrote. */
export default function FlagAnswer({ answer }: { answer: string }) {
  return <ReportButton type="ai" excerpt={answer.slice(0, MOST)} what="this answer" note="Your college’s moderators are sent this one answer from the AI, and nothing you wrote." />;
}
