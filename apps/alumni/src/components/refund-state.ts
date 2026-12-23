import type { RefundStatus } from '@campus/core/models/Payment';

export const REFUND_STATE: Record<RefundStatus, string> = { asked: 'Refund being sent', sent: 'Refund with the bank', done: 'Refunded', failed: 'Refund did not go through' };
