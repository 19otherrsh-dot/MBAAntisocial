import { auditLogRoute } from '@campus/core/routes/audit-log';
import { OFFICE_ACTIONS } from '@/lib/records/audit';

export const GET = auditLogRoute({ requireAlumniOffice: true }, OFFICE_ACTIONS);
