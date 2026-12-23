import LoginForm from '@campus/ui/auth/LoginForm';

export const metadata = { title: 'Sign in' };

/** No sign-up link: people join through their college. One account works for both apps. */
export default function LoginPage() {
  return <LoginForm subtitle="Use the account you had as a student, or the one you made when you joined." />;
}
