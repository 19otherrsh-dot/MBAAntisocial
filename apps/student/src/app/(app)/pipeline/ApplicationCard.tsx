'use client';

import Link from 'next/link';
import { Plus, Trash2, BookOpen, Bot } from 'lucide-react';
import { Select } from '@campus/ui/Field';
import { Chip } from '@campus/ui/Display';
import { nextRound, type Application, type Round } from './types';
import {
  APPLICATION_STAGES,
  APPLICATION_STAGE_META,
  APPLICATION_SOURCE_META,
  ROLE_TRACK_META,
  ROUND_TYPE_META,
  type ApplicationStage,
} from '@campus/core/constants';
import { companyHref } from '@campus/core/company';
import { cn, describeDeadline, formatDayLabel, pluralise } from '@campus/core/utils';
import styles from '../app.module.css';

export default function ApplicationCard({
  application,
  onAddRound,
  onOpenRound,
  onRemove,
  onStage,
}: {
  application: Application;
  onAddRound: () => void;
  onOpenRound: (round: Round) => void;
  onRemove: () => void;
  onStage: (stage: ApplicationStage) => void;
}) {
  const stageMeta = APPLICATION_STAGE_META[application.stage];
  const trackMeta = ROLE_TRACK_META[application.track];
  const upcoming = nextRound(application);

  const deadline = upcoming?.scheduledAt ? describeDeadline(upcoming.scheduledAt) : null;

  return (
    <article
      className={styles.appCard}
      style={{ borderLeftColor: `var(--${stageMeta.tone})` }}
    >
      <div className={styles.appTop}>
        <div style={{ minWidth: 0 }}>
          <h3 className={styles.appCompany}>
            <Link href={companyHref(application.company)}>{application.company}</Link>
          </h3>
          <p className={styles.appRole}>{application.role}</p>
        </div>
        <div className="row gap-2 wrap" style={{ justifyContent: 'flex-end' }}>
          <Chip tone={stageMeta.tone}>{stageMeta.label}</Chip>
        </div>
      </div>

      <div className="row gap-2 wrap">
        <Chip tone={trackMeta.tone}>{trackMeta.label}</Chip>
        <Chip outline>{APPLICATION_SOURCE_META[application.source].label}</Chip>
        {deadline && upcoming && (
          <span
            className={cn(
              styles.taskDue,
              deadline.urgency === 'overdue'
                ? styles.dueOverdue
                : deadline.urgency === 'urgent'
                  ? styles.dueUrgent
                  : deadline.urgency === 'soon'
                    ? styles.dueSoon
                    : styles.dueSafe
            )}
          >
            {ROUND_TYPE_META[upcoming.type].label} · {deadline.text}
          </span>
        )}
      </div>

      {/* The process, left to right. Where someone stands reads without opening
          anything, which is the only way a board like this stays useful. */}
      <div className={styles.roundStrip}>
        {application.rounds.map((round) => {
          const meta = ROUND_TYPE_META[round.type];
          const isNext = upcoming?._id === round._id;
          const scheduled = round.scheduledAt ? new Date(round.scheduledAt) : null;

          return (
            <button
              key={round._id}
              className={cn(
                styles.roundPip,
                round.outcome === 'cleared' && styles.roundCleared,
                round.outcome === 'rejected' && styles.roundRejected,
                isNext && round.outcome === 'pending' && styles.roundNext
              )}
              onClick={() => onOpenRound(round)}
            >
              <span className={styles.roundPipLabel}>{round.label || meta.label}</span>
              <span className={styles.roundPipMeta}>
                {round.outcome !== 'pending'
                  ? round.questionsLogged > 0
                    ? `${pluralise(round.questionsLogged, 'question')} logged`
                    : 'Add what they asked'
                  : scheduled
                    ? formatDayLabel(scheduled)
                    : 'No date'}
              </span>
            </button>
          );
        })}

        <button className={styles.addRoundPip} onClick={onAddRound}>
          <Plus size={13} />
          Round
        </button>
      </div>

      <div className={styles.appFoot}>
        <Link
          href={`/intel?company=${encodeURIComponent(application.company)}`}
          className={cn(styles.intelPill, application.intelAvailable === 0 && styles.intelPillEmpty)}
        >
          <BookOpen size={12} />
          {application.intelAvailable > 0
            ? `${pluralise(application.intelAvailable, 'question')} from your campus`
            : 'No intel yet — be the first'}
        </Link>

        {!stageMeta.closed && (
          <Link
            href={`/ai-interview?company=${encodeURIComponent(application.company)}&track=${application.track}`}
            className={styles.intelPill}
          >
            <Bot size={12} />
            Practise
          </Link>
        )}

        {!stageMeta.closed && (
          <Select
            aria-label={`Stage for ${application.company}`}
            value={application.stage}
            onChange={(event) => onStage(event.target.value as ApplicationStage)}
            options={APPLICATION_STAGES.map((value) => ({
              value,
              label: APPLICATION_STAGE_META[value].label,
            }))}
            className={styles.stageSelect}
          />
        )}

        <button
          onClick={onRemove}
          aria-label={`Remove ${application.company}`}
          style={{ marginLeft: 'auto', color: 'var(--text-muted)', display: 'flex', padding: 4 }}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </article>
  );
}
