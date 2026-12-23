import { CalendarHeart, Handshake, Landmark } from 'lucide-react';

/** What the platform is for. Shown on the way in, and on the home page until each part arrives. */
export const UPCOMING = [
  { icon: <CalendarHeart size={16} />, title: 'Events and reunions', body: 'See what is on, say you are coming, and find your batch there.' },
  { icon: <Handshake size={16} />, title: 'Mentoring and referrals', body: 'Offer an hour or an introduction to a student from your own college.' },
  { icon: <Landmark size={16} />, title: 'Memberships and chapters', body: 'Join the association, and the chapter in your city.' },
];
