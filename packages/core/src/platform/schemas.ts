import { z } from 'zod';
import { HEX_COLOUR } from '../branding/palette';
import { METRICS, PLAN_IDS } from '../plans/registry';
import { FEED_REACHES } from '../models/Institute';
import { PORTAL_IDS } from '../portals';

/** Anyone can get an address here, so these prove nothing about a college. */
const PUBLIC_EMAIL = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'yahoo.co.in', 'icloud.com',
  'me.com', 'proton.me', 'protonmail.com', 'rediffmail.com', 'aol.com', 'zoho.com', 'gmx.com', 'mail.com',
]);

const HOSTNAME = /^(?=.{4,200}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;
const hostname = (message: string) => z.string().trim().toLowerCase().regex(HOSTNAME, message);
const unique = <T>(items: T[]) => [...new Set(items)];

/** What a college's own admin may change: how it looks. */
export const brandingFields = z.object({
  logoUrl: z.union([z.literal(''), z.url({ protocol: /^https$/, message: 'Use a link that starts with https://' }).max(500)]),
  colour: z.union([z.literal(''), z.string().trim().toLowerCase().regex(HEX_COLOUR, 'Use a colour like #7a1f3d.')]),
});

/** What the platform team sets. */
export const collegeFields = z.object({
  name: z.string().trim().min(2, 'Give the college a name.').max(120).regex(/^[^<>@]+$/, 'Leave out <, > and @.'),
  emailDomains: z
    .array(
      hostname('Use a domain like college.ac.in.').refine((domain) => !PUBLIC_EMAIL.has(domain), 'Anyone can get an address there. Use the college’s own domain.')
    )
    .max(20)
    .transform(unique),
  openSignup: z.boolean(),
  hosts: z.array(hostname('Use a web address like students.college.ac.in.')).max(5).transform(unique),
  apps: z.object({ student: z.boolean(), alumni: z.boolean() }).refine((apps) => apps.student || apps.alumni, 'Switch on at least one app.'),
  feed: z.enum(FEED_REACHES).default('platform'),
  // Every one of them ticked is the same as none: whatever is added later is offered too.
  portals: z.array(z.enum(PORTAL_IDS)).default([]).transform((picked) => (new Set(picked).size === PORTAL_IDS.length ? [] : unique(picked))),
  programmes: z.array(z.object({ name: z.string().trim().min(1).max(80), durationYears: z.coerce.number().int().min(1).max(6) })).max(60),
  departments: z.array(z.string().trim().min(1).max(80)).max(100).transform(unique),
  plan: z.enum(PLAN_IDS),
  limits: z.partialRecord(z.enum(METRICS), z.coerce.number().int().min(0).max(10_000_000)),
  branding: brandingFields,
});

export type CollegeFields = z.infer<typeof collegeFields>;
export type BrandingFields = z.infer<typeof brandingFields>;
