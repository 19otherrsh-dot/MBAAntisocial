import Link from 'next/link';
import Button from '@campus/ui/Button';
import Notice from '@campus/ui/Notice';
import { LogoMark } from '@/components/Logo';

export const metadata = { title: 'Not found' };

export default function NotFound() {
  return (
    <Notice logo={<LogoMark size={40} />} title="Nothing here" body="This page does not exist.">
      <Link href="/home">
        <Button>Back to home</Button>
      </Link>
    </Notice>
  );
}
