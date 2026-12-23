'use client';

import { Copy } from 'lucide-react';
import Button from '@campus/ui/Button';
import { useToast } from '@campus/ui/Toast';
import styles from '@/app/(app)/app.module.css';

/** A link to pass on, always readable, because copying is not allowed everywhere. */
export default function CopyLink({ url }: { url: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Copied');
    } catch {
      toast.info('Select the link and copy it');
    }
  };
  return (
    <div className="row gap-3 wrap">
      <code className={`${styles.link} grow`} style={{ minWidth: 0 }}>{url}</code>
      <Button size="sm" variant="secondary" icon={<Copy size={14} />} onClick={copy}>Copy</Button>
    </div>
  );
}
