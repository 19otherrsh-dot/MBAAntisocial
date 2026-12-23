'use client';

import ErrorScreen, { type ErrorScreenProps } from '@campus/ui/ErrorScreen';
import { LogoMark } from '@/components/Logo';

export default function ErrorBoundary(props: ErrorScreenProps) {
  return <ErrorScreen {...props} logo={<LogoMark size={40} />} homeLabel="Back to home" />;
}
