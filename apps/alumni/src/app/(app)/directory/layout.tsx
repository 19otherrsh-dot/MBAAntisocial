import Tabs from '@/components/Tabs';
import { DIRECTORY_TABS } from '@/components/places';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Tabs label="Directory" tabs={DIRECTORY_TABS} />{children}</>;
}
