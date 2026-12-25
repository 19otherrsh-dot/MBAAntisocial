import { institutes, type Institute } from '../institutes/directory';
import { activeMembership } from '../membership/access';
import User from '../models/User';
import connectDB from '../mongodb';
import { brandCss } from './palette';

/** How a college looks, ready for a page to use. */
export interface Brand {
  name: string;
  logoUrl: string;
  css: string;
}

function brandOf(institute: Institute | null): Brand | null {
  if (!institute) return null;
  return { name: institute.name, logoUrl: institute.branding.logoUrl, css: brandCss(institute.branding.colour) };
}

/** Looks are never worth failing a page for. */
async function quietly(find: () => Promise<Institute | null>): Promise<Brand | null> {
  try {
    await connectDB();
    return brandOf(await find());
  } catch (error) {
    console.warn('[branding] using the default look:', (error as Error).message);
    return null;
  }
}

/** For signed-out pages: the college whose web address this is. */
export const brandForHost = (host: string | null) => quietly(async () => (host ? institutes.byHost(host) : null));

/** For signed-in pages: the college the person is looking at. */
export const brandForMember = (userId: string, wantedMembership?: string) =>
  quietly(async () => {
    const user = await User.findById(userId).select('campus batch portal course department years year senior role memberships suspendedAt').lean();
    const membership = user && activeMembership(user, wantedMembership);
    return membership ? institutes.byKey(membership.campus) : null;
  });
