import { sessionRoutes } from '@campus/core/routes/sessions';
import { sessions } from '@/lib/sessions';

export const POST = sessionRoutes(sessions).review;
