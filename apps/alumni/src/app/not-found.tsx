import ButtonLink from '@campus/ui/ButtonLink';
import Notice from '@campus/ui/Notice';
import { LogoMark } from '@/components/Logo';

export const metadata = { title: 'Not found' };

export default function NotFound() {
  return (
    <Notice logo={<LogoMark size={40} />} title="Nothing here" body="This page does not exist.">
      <ButtonLink href="/home">Back to home</ButtonLink>
    </Notice>
  );
}
