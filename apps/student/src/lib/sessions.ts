import { sessionService } from '@campus/core/sessions/service';
import { award, evaluateContributionBadges } from './gamification';

/**
 * Sessions with this app's rewards on top. Credited once a session has
 * happened, never on booking, and keyed on the slot: the ledger's unique index
 * makes a repeat a no-op.
 */
const forSlot = (id: string) => ({ entityType: 'slot', entity: id });

export const sessions = sessionService({
  async held({ id, mentorId, menteeId }) {
    await award(mentorId, 'mock_hosted', forSlot(id));
    await evaluateContributionBadges(mentorId);
    if (menteeId) await award(menteeId, 'mock_attended', forSlot(id));
  },
  async reviewed({ id, authorId, side }) {
    // Closed from the alumni app, where there are no points to give. This catches up.
    if (side === 'mentee') await award(authorId, 'mock_attended', forSlot(id));
    await award(authorId, 'feedback_given', forSlot(id));
  },
});
