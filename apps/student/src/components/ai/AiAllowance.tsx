'use client';

import { useApiQuery } from '@campus/ui/client/hooks';
import { pluralise } from '@campus/core/utils';

/** How many AI replies are left today, before someone starts something they cannot finish. */
export default function AiAllowance() {
  const { data } = useApiQuery<{ left: number; limit: number; campusSpent: boolean }>('/api/ai/usage');
  if (!data) return null;
  return (
    <p className="dim tnum" style={{ fontSize: 'var(--t-sm)' }}>
      {data.campusSpent
        ? 'Your campus has used its AI allowance for this month. It resets on the 1st.'
        : data.left === 0
          ? 'You have used today’s AI replies. They reset at midnight.'
          : `${pluralise(data.left, 'AI reply', 'AI replies')} left today.`}
    </p>
  );
}
