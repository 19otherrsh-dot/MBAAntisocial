import QRCode from 'qrcode';
import { route } from '@campus/core/api/handler';
import { instituteFor } from '@campus/core/institutes/directory';
import { joinUrl } from '@/lib/joining/links';

/** The join page as a QR code, large enough to print on a banner. */
export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => {
  const svg = await QRCode.toString(joinUrl(await instituteFor(actor.campus)), { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Content-Disposition': 'inline; filename="join-qr.svg"', 'Cache-Control': 'no-store' } });
});
