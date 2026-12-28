import { headers } from 'next/headers';
import { institutes } from '@campus/core/institutes/directory';
import { joinable } from '@campus/core/institutes/signup';
import connectDB from '@campus/core/mongodb';
import { portalsAt } from '@campus/core/portals/offered';
import RegisterForm from './RegisterForm';
import { isPortal } from '@campus/core/portals';

/** Sign-up, offering the colleges someone could join from here. On a college's own address, it is already chosen. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ field?: string | string[] }> }) {
  const { field } = await searchParams;
  const host = (await headers()).get('host') ?? '';
  await connectDB();
  const colleges = joinable(await institutes.list(), 'student').map((college) => ({ key: college.key, name: college.name, portals: portalsAt(college) }));
  const own = await institutes.byHost(host);
  return <RegisterForm colleges={colleges} preset={colleges.some(({ key }) => key === own?.key) ? own!.key : ''} portal={isPortal(field) ? field : null} />;
}
