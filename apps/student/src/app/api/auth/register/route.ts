import { assertRoomForMember } from '@campus/core/plans/usage';
import { publicRoute, created } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { registerSchema } from '@/lib/validation';
import { env, isEmailDomainAllowed } from '@campus/core/env';
import { institutes } from '@campus/core/institutes/directory';
import { decideSignup } from '@campus/core/institutes/signup';
import { issueToken, VERIFY_EMAIL_TTL_MS } from '@campus/core/tokens';
import { sendVerificationEmail } from '@campus/core/email';
import User from '@campus/core/models/User';
import { track } from '@campus/core/analytics/track';
import { assertOffered } from '@campus/core/portals/offered';
import { place } from '@campus/core/portals/studies';

/**
 * Account creation.
 *
 * Seniors are given the `mentor` role so they can publish availability,
 * but `mentorProfile.acceptingBookings` stays false until they opt in — nobody
 * is enrolled into mentoring by the mere fact of being further along.
 *
 * Campus is the boundary every query in the product is scoped by, so it cannot
 * be something the user merely claims. Where a college has email domains, the
 * address decides the college and has to be confirmed before the account can
 * sign in. See `decideSignup`.
 */
export const POST = publicRoute({ body: registerSchema, rateLimit: 'register' }, async ({ body }) => {
  const proven = await institutes.byEmail(body.email);
  // A college's own domain is always welcome; ALLOWED_EMAIL_DOMAINS limits the rest.
  if (!proven && !isEmailDomainAllowed(body.email)) {
    throw ApiError.forbidden(
      'That email domain is not eligible yet. Use your institute address, or ask your campus lead to add it.'
    );
  }

  const institute = await institutes.byKey(body.campus);
  const decision = decideSignup(institute, proven);
  if (!decision.allow) {
    throw ApiError.unprocessable('Some fields need fixing.', { [decision.field]: decision.message });
  }

  assertOffered(institute!, body.studies.portal);

  const existing = await User.exists({ email: body.email });
  if (existing) {
    throw ApiError.conflict('An account with that email already exists. Try signing in.');
  }

  await assertRoomForMember(body.campus);

  const { years } = body.studies;
  const placed = place(body.isAlumni ? { ...body.studies, year: years } : body.studies);
  if (body.isAlumni) placed.batch = `${body.gradYear! - years}-${String(body.gradYear).slice(-2)}`;
  const role = body.isAlumni ? 'alumni' : placed.senior ? 'mentor' : 'student';
  const badges = body.isAlumni ? ['alumni'] : [];

  const verification = env.requireEmailVerification ? issueToken(VERIFY_EMAIL_TTL_MS) : null;

  const user = await User.create({
    name: body.name,
    email: body.email,
    password: body.password, // Hashed by the schema's pre-save hook.
    campus: body.campus,
    ...placed,
    role,
    badges,
    mentorProfile: {
      acceptingBookings: false,
      offers: [],
      weeklyCapacity: 3,
      headline: '',
      companies: [],
    },
    ...(verification
      ? { emailVerification: { tokenHash: verification.tokenHash, expiresAt: verification.expiresAt } }
      : {}),
  });

  await track(String(user._id), { name: 'signed_up', props: { method: 'password' } });
  if (verification) await sendVerificationEmail(user.email, user.name, verification.raw);

  return created({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      campus: user.campus,
      role: user.role,
    },
    verificationRequired: Boolean(verification),
  });
});
