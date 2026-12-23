import { NextResponse } from 'next/server';
import connectDB from '@campus/core/mongodb';
import { accountForHook, heardFrom } from '@campus/core/payments/account';
import { readReport, signedByRazorpay } from '@campus/core/payments/razorpay';
import { settleReport } from '@campus/core/payments/settle';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** Far more than Razorpay sends. */
const MOST = 200_000;

/**
 * Razorpay reporting that something happened in a college's account. Believed
 * only when signed with that college's own secret, and even then it is only a
 * nudge: what was paid is looked up. An error here has Razorpay try again.
 */
export async function POST(request: Request, { params }: { params: Promise<{ hook: string }> }) {
  if (Number(request.headers.get('content-length') ?? 0) > MOST) return new NextResponse('Too big', { status: 413 });
  // Exactly as sent: the signature covers the bytes, not the meaning.
  const raw = await request.text();
  await connectDB();
  const account = raw.length <= MOST ? await accountForHook((await params).hook) : null;
  if (!account || !signedByRazorpay(raw, request.headers.get('x-razorpay-signature') ?? '', account.secret)) return new NextResponse('Bad signature', { status: 401 });
  await heardFrom(account.campus);
  try {
    await settleReport(account.campus, readReport(raw));
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'payment report not settled', campus: account.campus, error: String(error) }));
    return new NextResponse('Try again', { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
