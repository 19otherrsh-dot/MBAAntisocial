import { auditLogRoute } from '@campus/core/routes/audit-log';
import { OFFICE_ACTIONS } from '@campus/core/alumni/audit-labels';

export const GET = auditLogRoute({ requireAlumniOffice: true }, OFFICE_ACTIONS);
