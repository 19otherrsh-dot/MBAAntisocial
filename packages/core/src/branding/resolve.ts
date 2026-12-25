import { institutes, type Institute } from '../institutes/directory';
import { activeMembership } from '../membership/access';
import User from '../models/User';
import connectDB from '../mongodb';
import { brandCss } from './palette';
import { portalOf } from '../portals';

/** How a college looks, ready for a page to use. */
export interface Brand {
  name: string;
  logoUrl: string;
  css: string;
}

function brandOf(institute: Institute | null, fallback = ''): Brand | null {
  if (!institute) return null;
  return { name: institute.name, logoUrl: institute.branding.logoUrl, css: brandCss(institute.branding.colour || fallback) };
}

/** Looks are never worth failing a page for. */
async function quietly(find: () => Promise<Brand | null>): Promise<Brand | null> {
  try {
    await connectDB();
    return await find();
  } catch (error) {
    console.warn('[branding] using the default look:', (error as Error).message);
    return null;
  }
}

/** For signed-out pages: the college whose web address this is. */
export const brandForHost = (host: string | null) => quietly(async () => (host ? brandOf(await institutes.byHost(host)) : null));

/** For signed-in pages: the college the person is looking at. A college with no colour of its own gets the one of their field, where the app has fields. */
export const brandForMember = (userId: string, wantedMembership?: string, fieldColours = false) =>
  quietly(async () => {
    const user = await User.findById(userId).select('campus batch portal course department years year senior role memberships suspendedAt').lean();
    const membership = user && activeMembership(user, wantedMembership);
    return membership ? brandOf(await institutes.byKey(membership.campus), fieldColours ? portalOf(membership.portal).colour : '') : null;
  });
