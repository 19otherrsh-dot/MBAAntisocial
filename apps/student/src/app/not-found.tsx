import Link from 'next/link';
import { Home } from 'lucide-react';
import Button from '@campus/ui/Button';
import Notice from '@campus/ui/Notice';
import { LogoMark } from '@/components/brand/Logo';

export const metadata = { title: 'Not found' };

export default function NotFound() {
  return (
    <Notice logo={<LogoMark size={40} />} title="Nothing here" body="This page does not exist, or it was scoped to a campus that is not yours.">
      <Link href="/home">
        <Button icon={<Home size={16} />}>Back to Today</Button>
      </Link>
    </Notice>
  );
}
