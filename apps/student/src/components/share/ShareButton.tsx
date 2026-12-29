'use client';

import { Share2 } from 'lucide-react';
import Button, { type ButtonProps } from '@campus/ui/Button';
import { useToast } from '@campus/ui/Toast';

/** Passes something on through whatever the phone shares with. Where there is nothing of the kind, the link is copied. */
export default function ShareButton({ title, text, path, children, ...look }: { title: string; text: string; path: string } & Pick<ButtonProps, 'variant' | 'size' | 'fullWidth' | 'children'>) {
  const toast = useToast();
  const share = async () => {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      // Closing the sheet is a change of mind, and not a problem.
      await navigator.share({ title, text, url }).catch((caught: Error) => { if (caught.name !== 'AbortError') toast.error('That did not share', 'Copy the address of this page instead.'); });
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`).then(() => toast.success('Copied', 'Paste it wherever your friends are.'), () => toast.error('That did not copy', url));
  };
  return <Button variant="ghost" icon={<Share2 size={17} />} onClick={() => void share()} {...look}>{children}</Button>;
}
