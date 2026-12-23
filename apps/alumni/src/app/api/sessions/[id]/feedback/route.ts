import { sessionRoutes } from '@campus/core/routes/sessions';
import { sessionService } from '@campus/core/sessions/service';
import { admitMember } from '@/lib/help';

export const POST = sessionRoutes(sessionService(), admitMember).review;
