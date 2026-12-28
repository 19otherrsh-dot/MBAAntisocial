'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Layers, ArrowBigUp, ShieldCheck, Clock3, Trash2 } from 'lucide-react';
import { Avatar, Chip } from '@campus/ui/Display';
import HelpBadge from '@campus/ui/help/HelpBadge';
import { ROUND_TYPE_META, QUESTION_DIFFICULTY_META, QUESTION_FRESHNESS_MONTHS } from '@campus/core/constants';
import { companyHref } from '@campus/core/company';
import { cn, formatDate, timeAgo } from '@campus/core/utils';
import FlashcardDialog from './FlashcardDialog';
import styles from '../app.module.css';
import type { Question } from './types';

export default function QuestionCard({
  question,
  onUpvote,
  onDelete,
}: {
  question: Question;
  onUpvote: () => void;
  onDelete: () => void;
}) {
  const roundMeta = ROUND_TYPE_META[question.roundType];
  const difficultyMeta = QUESTION_DIFFICULTY_META[question.difficulty];
  const [making, setMaking] = useState(false);

  return (
    <article className={styles.qCard}>
      <div className={styles.qMeta}>
        <Link href={companyHref(question.company)}>
          <Chip tone="slate">{question.company}</Chip>
        </Link>
        <Chip tone={roundMeta.tone}>{roundMeta.label}</Chip>
        <Chip tone={difficultyMeta.tone}>{difficultyMeta.label}</Chip>
        {question.verified && (
          <Chip tone="teal" icon={<ShieldCheck size={11} />} title="Logged from a tracked round">
            First-hand
          </Chip>
        )}
        {question.dated && (
          <span className={styles.qDated} title={`Older than ${QUESTION_FRESHNESS_MONTHS} months`}>
            <Clock3 size={11} style={{ display: 'inline', marginRight: 3 }} />
            {formatDate(question.askedAt)}
          </span>
        )}
      </div>

      <p className={styles.qText}>{question.question}</p>

      {question.guidance && (
        <div className={styles.qGuidance}>
          <span className={styles.qGuidanceLabel}>What they wish they had said</span>
          {question.guidance}
        </div>
      )}

      <div className={styles.qFoot}>
        <button
          className={cn(styles.voteBtn, question.hasUpvoted && styles.voteActive)}
          onClick={onUpvote}
          disabled={question.isOwn}
          aria-pressed={question.hasUpvoted}
          title={question.isOwn ? 'You logged this' : 'Mark as useful'}
        >
          <ArrowBigUp size={14} />
          {question.upvoteCount}
        </button>

        <button className={styles.voteBtn} onClick={() => setMaking(true)} title="Make a flashcard" aria-label="Make a flashcard">
          <Layers size={14} />
        </button>

        <div className={styles.qAttribution}>
          {question.contributor ? (
            <>
              <Avatar
                name={question.contributor.name}
                image={question.contributor.image}
                seed={question.contributor._id}
                size={20}
              />
              <span className="truncate">
                {question.contributor.name}
                {question.contributor.batch ? ` · ${question.contributor.batch}` : ''}
              </span>
              {question.help && !question.anonymous && <HelpBadge help={question.help} />}
            </>
          ) : (
            <span>Logged anonymously</span>
          )}
          <span>· asked {timeAgo(question.askedAt)}</span>
        </div>

        {question.isOwn && (
          <button
            onClick={onDelete}
            aria-label="Delete this question"
            style={{ marginLeft: 'auto', color: 'var(--text-muted)', display: 'flex', padding: 4 }}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {making && <FlashcardDialog question={question.question} hint={question.guidance} onClose={() => setMaking(false)} />}
    </article>
  );
}
