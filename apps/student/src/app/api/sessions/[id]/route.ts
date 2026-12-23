import { sessionRoutes } from '@campus/core/routes/sessions';
import { sessions } from '@/lib/sessions';

export const { PATCH, DELETE } = sessionRoutes(sessions);
