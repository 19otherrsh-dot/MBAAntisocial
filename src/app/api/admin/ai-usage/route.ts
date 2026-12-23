import { route, ok } from '@/lib/api/handler';
import { campusAiUsage } from '@/lib/ai-usage/report';

export const GET = route({ requireAdmin: true }, async ({ actor }) => ok(await campusAiUsage(actor)));
