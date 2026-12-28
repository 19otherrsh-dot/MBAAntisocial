import { ImageResponse } from 'next/og';
import { APPS } from '@campus/core/apps';

export const alt = `${APPS.student.name}: college, in one app`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** What a link to the app looks like when someone sends it to a class group. Made once, when the app is built. */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 56, padding: '0 84px', background: '#6d4aff', color: '#ffffff' }}>
        <svg width="300" height="300" viewBox="0 0 120 120">
          <path d="M24 58 Q12 40 16 26" fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" />
          <path d="M96 58 Q108 40 104 26" fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" />
          <path d="M22 34a14 14 0 0 1 14-14h40l22 22v48a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14V34Z" fill="#ffffff" />
          <path d="M76 20l22 22H84a8 8 0 0 1-8-8V20Z" fill="#cfc4ff" />
          <circle cx="100" cy="18" r="6" fill="#ffffff" />
          <circle cx="44" cy="58" r="7" fill="#2a2640" /><circle cx="76" cy="58" r="7" fill="#2a2640" />
          <path d="M48 74 q12 16 24 0 Z" fill="#2a2640" />
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ fontSize: 40, opacity: 0.9 }}>{APPS.student.name}</div>
          <div style={{ fontSize: 84, lineHeight: 1.05, marginTop: 10 }}>College, in one app</div>
          <div style={{ fontSize: 36, lineHeight: 1.35, marginTop: 26, opacity: 0.92 }}>Two-minute lessons, seniors to ask, and every deadline in one list.</div>
        </div>
      </div>
    ),
    size
  );
}
