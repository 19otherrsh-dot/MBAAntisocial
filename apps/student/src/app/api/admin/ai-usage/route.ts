import { route, ok } from '@campus/core/api/handler';
import { campusAiUsage } from '@campus/core/ai-usage/report';

export const GET = route({ requireAdmin: true }, async ({ actor }) => ok(await campusAiUsage(actor)));
