import type { Metadata } from 'next';
import { wordsHere } from '@campus/core/i18n/server';
import LoginForm from '@campus/ui/auth/LoginForm';

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await wordsHere()).say('Sign in') });

/** No sign-up link: people join through their college. One account works for both apps. */
export default function LoginPage() {
  return <LoginForm subtitle="Use the account you had as a student, or the one you made when you joined." />;
}
