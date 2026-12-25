import type { PracticeTopic } from '../topics';

const motion = (id: string, about: string, title: string): PracticeTopic => ({ id: `db-${id}`, kind: 'debate', about, title });

export const DEBATES: readonly PracticeTopic[] = [
  motion('english', 'Language', 'This house would teach every degree in the student’s mother tongue'),
  motion('degree', 'Education', 'This house believes a degree matters less every year'),
  motion('internship', 'Work', 'This house would ban unpaid internships'),
  motion('history', 'Society', 'This house would take down statues of people who did great harm'),
  motion('reels', 'Media', 'This house believes short videos have made us worse at thinking'),
  motion('voting', 'Politics', 'This house would make voting compulsory'),
  motion('zoo', 'Ethics', 'This house would close all zoos'),
  motion('space', 'Science', 'This house believes money for space should wait until everyone has clean water'),
  motion('ai-art', 'Culture', 'This house would refuse to call anything made by AI art'),
  motion('judges', 'Law', 'This house would show every trial live on television'),
  motion('science-funding', 'Science', 'This house would fund only research with a use in sight'),
  motion('forgive', 'Ethics', 'This house believes everyone deserves to have their worst post forgotten'),
];
