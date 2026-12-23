'use client';

import Tabs from '../Tabs';

const TABS = [['/help', 'Sessions'], ['/help/programmes', 'Programmes'], ['/help/referrals', 'Referrals'], ['/help/settings', 'Your offer']] as const;

export default function HelpTabs() {
  return <Tabs label="Help students" tabs={TABS} />;
}
