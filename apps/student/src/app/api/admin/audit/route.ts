import { auditLogRoute } from '@campus/core/routes/audit-log';

export const GET = auditLogRoute({ requireAdmin: true });
