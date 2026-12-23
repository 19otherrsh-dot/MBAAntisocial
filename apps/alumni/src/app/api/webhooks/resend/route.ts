import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { env } from '@campus/core/env';
import connectDB from '@campus/core/mongodb';
import { recordMailEvent, type MailEvent } from '@/lib/mail/events';

export const dynamic = 'force-dynamic';

/** The email provider reporting bounces and spam complaints. Only believed when it is signed. */
export async function POST(request: Request) {
  const webhookSecret = env.RESEND_WEBHOOK_SECRET;
  if (!webhookSecret) return new NextResponse('Not configured', { status: 503 });
  const header = (name: string) => request.headers.get(name) ?? '';
  let event: MailEvent;
  try {
    event = new Resend(env.RESEND_API_KEY ?? 're_unused').webhooks.verify({
      payload: await request.text(),
      headers: { id: header('svix-id'), timestamp: header('svix-timestamp'), signature: header('svix-signature') },
      webhookSecret,
    }) as MailEvent;
  } catch {
    return new NextResponse('Bad signature', { status: 401 });
  }
  await connectDB();
  await recordMailEvent(event);
  return NextResponse.json({ ok: true });
}
