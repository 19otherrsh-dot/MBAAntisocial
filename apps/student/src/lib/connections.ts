import { membershipAt, sharedCampuses } from '@campus/core/membership/access';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Message from '@campus/core/models/Message';
import Bounty from '@campus/core/models/Bounty';
import Job from '@campus/core/models/Job';
import User from '@campus/core/models/User';
import { ApiError } from '@campus/core/api/errors';
import { areApart } from '@campus/core/safety/blocks';
import { MODERATOR_ROLES } from '@campus/core/constants';

/**
 * Who may message whom.
 *
 * The scheduling module exists because unstructured DMs to seniors are the
 * problem it replaces — structure, slots, and rubrics are the fix. An open
 * inbox reintroduces exactly that, and it bypasses the booking cap built to
 * stop seniors being flooded, since a DM respects no cap.
 *
 * So messaging is not a general capability. It unlocks between two people once
 * something has actually happened between them:
 *
 *  1. They completed a session together — follow-up after a mock is the whole
 *     point, and both parties chose to be there.
 *  2. The other person messaged first — a reply must always work, or the
 *     feature is a trap.
 *  3. One of them posted an opportunity inviting contact — posting a referral
 *     offer *is* the opt-in, so honouring it is not a loophole.
 *  4. They are in the same cost split and it is full: they have money to settle.
 *  5. A moderator is involved — moderation needs to be able to reach people.
 *
 * A block between two people closes it again, whatever has happened between them.
 *
 * Everything else is a cold DM, which is the behaviour this product sells
 * against.
 */

export type ConnectionReason =
  | 'completed_session'
  | 'existing_thread'
  | 'open_to_contact'
  | 'same_split'
  | 'moderator';

export interface ConnectionCheck {
  allowed: boolean;
  reason?: ConnectionReason;
}

export async function checkConnection(
  actorId: string,
  actorRole: string,
  peerId: string
): Promise<ConnectionCheck> {
  if (actorId === peerId) return { allowed: false };

  /*
   * Campus is checked before anything else. Nothing else in the product crosses
   * campuses, and an un-scoped inbox would be the one hole through which a
   * stranger at another institute could reach a student.
   */
  const [actor, peer] = await Promise.all([
    User.findById(actorId).select('campus batch portal course department years year senior role memberships suspendedAt').lean(),
    User.findById(peerId).select('campus batch portal course department years year senior role memberships suspendedAt').lean(),
  ]);

  if (!actor || !peer) return { allowed: false };

  // Alumni keep access to their own campus after graduating.
  const shared = sharedCampuses(actor, peer);
  if (shared.length === 0) return { allowed: false };

  // A moderator can reach the people they moderate, and nobody else's.
  if (
    MODERATOR_ROLES.includes(actorRole as never) &&
    shared.some((campus) => MODERATOR_ROLES.includes(membershipAt(actor, campus)!.role))
  ) {
    return { allowed: true, reason: 'moderator' };
  }

  if (await areApart(actorId, peerId)) return { allowed: false };

  const [sharedSession, priorMessage, openOffer, split] = await Promise.all([
    InterviewSlot.exists({
      status: 'completed',
      $or: [
        { mentor: actorId, bookedBy: peerId },
        { mentor: peerId, bookedBy: actorId },
      ],
    }),
    // Only a message *from* the peer opens the thread. A message the actor sent
    // cannot be its own justification, or the gate opens itself.
    Message.exists({ sender: peerId, receiver: actorId }),
    Job.exists({ author: peerId, isActive: true, invitesContact: true }),
    Bounty.exists({ slotsFilled: { $all: [actorId, peerId] }, status: 'filled', hiddenAt: { $exists: false } }),
  ]);

  if (sharedSession) return { allowed: true, reason: 'completed_session' };
  if (priorMessage) return { allowed: true, reason: 'existing_thread' };
  if (openOffer) return { allowed: true, reason: 'open_to_contact' };
  if (split) return { allowed: true, reason: 'same_split' };

  return { allowed: false };
}

/** Throws a 403 explaining how to unlock the conversation. */
export async function assertCanMessage(
  actorId: string,
  actorRole: string,
  peerId: string
): Promise<ConnectionReason> {
  const result = await checkConnection(actorId, actorRole, peerId);

  if (!result.allowed) {
    throw ApiError.forbidden(
      'You can message someone once you have completed a session together, if they have posted an opportunity inviting contact, or if you are in the same full cost split. Book a slot with them instead of a cold message.'
    );
  }

  return result.reason!;
}
