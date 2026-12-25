import { Home } from 'lucide-react';
import ButtonLink from '@campus/ui/ButtonLink';
import Notice from '@campus/ui/Notice';
import { LogoMark } from '@/components/brand/Logo';

export const metadata = { title: 'Not found' };

export default function NotFound() {
  return (
    <Notice logo={<LogoMark size={40} />} title="Nothing here" body="This page does not exist, or it was scoped to a campus that is not yours.">
      <ButtonLink href="/home" icon={<Home size={16} />}>Back to Today</ButtonLink>
    </Notice>
  );
}
