import { WifiOff } from 'lucide-react';
import Notice from '@campus/ui/Notice';
import Button from '@campus/ui/Button';
import { LogoMark } from '@/components/brand/Logo';

export const metadata = { title: 'Offline' };

/**
 * Shown in place of the page that was asked for, at its address, so opening it
 * again is all it takes. Plain script, since the app's own code may be what
 * could not be fetched. HEAD, which the service worker leaves to the network.
 */
const COME_BACK = `
(function () {
  var again = function () { location.reload(); };
  addEventListener('online', again);
  setInterval(function () { fetch('/robots.txt', { method: 'HEAD', cache: 'no-store' }).then(again, function () {}); }, 5000);
  document.getElementById('again').onclick = again;
  document.getElementById('back').onclick = function () { history.back(); };
  if (history.length < 2) document.getElementById('back').hidden = true;
})();
`;

/** Served by the service worker when a page is requested with no connection. */
export default function OfflinePage() {
  return (
    <>
      <Notice
        logo={<><LogoMark size={40} /><WifiOff size={28} strokeWidth={1.6} aria-hidden style={{ color: 'var(--text-muted)' }} /></>}
        title="You are offline"
        body="This page opens by itself as soon as there is a connection."
      >
        <Button id="again">Try again</Button>
        <Button id="back" variant="secondary">Go back</Button>
      </Notice>
      <script dangerouslySetInnerHTML={{ __html: COME_BACK }} />
    </>
  );
}
