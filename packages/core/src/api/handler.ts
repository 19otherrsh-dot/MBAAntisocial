import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { z, type ZodType } from 'zod';
import { auth } from '../auth';
import connectDB from '../mongodb';
import { canPostReferrals } from '../alumni';
import User from '../models/User';
import { CURRENT_APP, mayUse } from '../apps';
import { defaultInstitute, institutes } from '../institutes/directory';
import { activeMembership } from '../membership/access';
import { adoptMemberships } from '../membership/service';
import { hasStepUp } from '../security/two-factor';
import { ApiError, toErrorResponse } from './errors';
import { consume, type RateLimitName, clientIdentifier } from './rate-limit';
import { ADMIN_ROLES, MENTOR_ROLES, MODERATOR_ROLES, OFFICE_ROLES, STAFF_ROLES, type UserRole } from '../constants';
import { portalOf, type PortalId } from '../portals';

/** The authenticated caller, resolved once per request. */
export interface Actor {
  id: string;
  name: string;
  email: string;
  campus: string;
  batch: string;
  portal: PortalId;
  course: string;
  department: string;
  years: number;
  year: number;
  senior: boolean;
  role: UserRole;
  canMentor: boolean;
  canModerate: boolean;
  canReadReport: boolean;
  isAdmin: boolean;
  /** Runs the college's alumni office. */
  isAlumniOffice?: boolean;
  /** Not merely someone who says they graduated from here. */
  isVerified?: boolean;
  canPostReferrals: boolean;
  twoFactorEnabled: boolean;
  /** This session's id, which step-up grants are bound to. */
  sid: string;
  /** The membership this request acts as, and the college's display name. */
  membershipId?: string;
  /** Runs the platform, across colleges. */
  isOperator?: boolean;
  campusName?: string;
}

/** Which of their colleges the person is looking at. Only ever selects among their own. */
export const ACTIVE_COLLEGE_COOKIE = 'active-college';

export interface RouteContext<TBody, TQuery> {
  request: NextRequest;
  actor: Actor;
  body: TBody;
  query: TQuery;
  params: Record<string, string>;
}

interface RouteOptions<TBody, TQuery> {
  /** Schema for the JSON request body. Omit for methods without one. */
  body?: ZodType<TBody>;
  /** Schema applied to URL search params. */
  query?: ZodType<TQuery>;
  /** Throttle bucket, keyed on the caller's user id. */
  rateLimit?: RateLimitName;
  /**
   * Works for anyone signed in, even with no college open in this app. For
   * joining one: until then there is nothing else to be a member of.
   */
  anyCollege?: boolean;
  /** Restrict the route to roles able to host sessions. */
  requireMentor?: boolean;
  /** Restrict the route to moderators and admins. */
  requireModerator?: boolean;
  /** Restrict the route to institute staff reading the campus report. */
  requireStaff?: boolean;
  /** Restrict the route to institute administrators. */
  requireAdmin?: boolean;
  /** Restrict the route to the college's alumni office. */
  requireAlumniOffice?: boolean;
  /** Restrict the route to the people who run the platform. */
  requireOperator?: boolean;
}

/*
 * Operator, admin, alumni office and moderator routes also require two-step verification,
 * recently passed in this session. It is implied by those options rather than
 * a separate flag, so a new privileged route cannot forget it.
 */

type Handler<TBody, TQuery> = (
  ctx: RouteContext<TBody, TQuery>
) => Promise<NextResponse | Response>;

type NextRouteArgs = { params: Promise<Record<string, string>> };

/**
 * Wraps an authenticated route handler with the concerns every route in this
 * app needs: session resolution, role gating, DB connection, body and query
 * validation, throttling, and uniform error serialisation. Handlers below this
 * line can assume a valid `actor` and parsed input, and may `throw ApiError`.
 */
export function route<TBody = undefined, TQuery = undefined>(
  options: RouteOptions<TBody, TQuery>,
  handler: Handler<TBody, TQuery>
) {
  return async (request: NextRequest, routeArgs?: NextRouteArgs): Promise<Response> => {
    try {
      const session = await auth();
      if (!session?.user?.id) throw ApiError.unauthorized();

      // Throttle on identity so one account cannot burn a shared IP's budget.
      if (options.rateLimit) await consume(options.rateLimit, session.user.id);

      /*
       * Input is validated before the database is touched. A malformed request
       * should cost a schema parse, not a connection from the pool — and it
       * means a validation failure reports as 422 even when the database is
       * unreachable, rather than being masked by a connection error.
       */
      const body = options.body ? await parseBody(request, options.body) : (undefined as TBody);
      const query = options.query
        ? parseQuery(request, options.query)
        : (undefined as TQuery);

      await connectDB();

      const actor = await resolveActor(
        session.user.id,
        session.user.authAt,
        session.user.sid,
        request.cookies.get(ACTIVE_COLLEGE_COOKIE)?.value,
        options.anyCollege
      );

      if (options.requireMentor && !actor.canMentor) {
        throw ApiError.forbidden('Only seniors, alumni, and staff can do this.');
      }
      if (options.requireModerator && !actor.canModerate) {
        throw ApiError.forbidden('Moderator access required.');
      }
      if (options.requireStaff && !actor.canReadReport) {
        throw ApiError.forbidden('This report is limited to institute staff.');
      }
      if (options.requireAdmin && !actor.isAdmin) {
        throw ApiError.forbidden('Admin access required.');
      }
      if (options.requireAlumniOffice && !actor.isAlumniOffice) {
        throw ApiError.forbidden('This is for your college’s alumni office.');
      }
      if (options.requireOperator && !actor.isOperator) {
        throw ApiError.forbidden('This page is for the platform team.');
      }
      if (options.requireOperator || options.requireAdmin || options.requireAlumniOffice || options.requireModerator) await assertStepUp(actor);

      const params = routeArgs ? await routeArgs.params : {};

      return await handler({ request, actor, body, query, params });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

/**
 * Builds the caller from the database, not from the session token.
 *
 * A JWT is a snapshot taken at sign-in and valid for thirty days. Authorising
 * from it meant a suspended account kept full access until the token expired, a
 * revoked moderator stayed a moderator, and anything that could write to the
 * token could grant itself a role. The token now proves only *who* is calling;
 * what they may do is read fresh on every request, by primary key.
 */
export async function resolveActor(
  userId: string,
  authAt: number | undefined,
  sid: string | undefined,
  wantedMembership: string | undefined,
  anyCollege = false
): Promise<Actor> {
  const user = await User.findById(userId)
    .select('name email campus batch portal course department years year senior role memberships platformRole suspendedAt passwordChangedAt sessionsRevokedAt twoFactor.enabledAt alumniConfirmedAt createdAt')
    .lean();

  if (!user) throw ApiError.unauthorized();

  if (!user.memberships?.length) await adoptMemberships(userId);

  const isOperator = user.platformRole === 'operator';
  const known = new Map((await institutes.list()).map((institute) => [institute.key, institute]));
  const collegeOf = (campus: string) => known.get(campus) ?? defaultInstitute(campus);

  const anywhere = activeMembership(user, wantedMembership);
  if (!anywhere) {
    throw new ApiError(403, 'suspended', 'This account is suspended. Contact your campus moderator.');
  }

  // A password change signs out every session that existed before it.
  if (user.passwordChangedAt && (authAt ?? 0) < user.passwordChangedAt.getTime()) {
    throw ApiError.unauthorized('Your password changed. Sign in again.');
  }

  // So does "sign out everywhere", by the person or an admin.
  if (user.sessionsRevokedAt && (authAt ?? 0) < user.sessionsRevokedAt.getTime()) {
    throw ApiError.unauthorized('You were signed out. Sign in again.');
  }

  // An operator must still be able to reach the page that resumes a college.
  const membership =
    activeMembership(user, wantedMembership, (entry) => mayUse(CURRENT_APP, collegeOf(entry.campus), entry)) ??
    (isOperator || anyCollege ? anywhere : null);
  const institute = collegeOf((membership ?? anywhere).campus);
  if (!membership) {
    throw new ApiError(403, 'college_unavailable', `${institute.name} is not open here right now. Contact your college's admin.`);
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    campus: membership.campus,
    campusName: institute.name,
    isOperator,
    membershipId: membership._id ? String(membership._id) : undefined,
    batch: membership.batch,
    portal: portalOf(membership.portal).id,
    course: membership.course ?? '',
    department: membership.department ?? '',
    years: membership.years ?? 2,
    year: membership.year,
    senior: membership.senior ?? false,
    role: membership.role,
    canMentor: MENTOR_ROLES.includes(membership.role),
    canModerate: MODERATOR_ROLES.includes(membership.role),
    canReadReport: STAFF_ROLES.includes(membership.role),
    isAdmin: ADMIN_ROLES.includes(membership.role),
    isAlumniOffice: OFFICE_ROLES.includes(membership.role),
    isVerified: membership.role !== 'alumni' || Boolean(membership.alumniConfirmedAt),
    canPostReferrals: canPostReferrals(membership),
    twoFactorEnabled: Boolean(user.twoFactor?.enabledAt),
    sid: sid ?? '',
  };
}

/** Two-step verification, recently passed. `route` does this for staff options; call it only where staff and others share a route. */
export async function assertStepUp(actor: Actor): Promise<void> {
  if (!actor.twoFactorEnabled) {
    throw new ApiError(
      403,
      'two_factor_setup_required',
      'Turn on two-step verification in your profile to use this.'
    );
  }
  if (!(await hasStepUp(actor.id, actor.sid))) {
    throw new ApiError(403, 'two_factor_required', 'Enter a code from your authenticator app to continue.');
  }
}

/**
 * Same wrapper for routes that must work without a session (registration).
 * Throttling keys on client IP since there is no user yet.
 */
export function publicRoute<TBody = undefined, TQuery = undefined>(
  options: Omit<RouteOptions<TBody, TQuery>, 'anyCollege' | 'requireMentor' | 'requireModerator' | 'requireStaff' | 'requireAdmin' | 'requireAlumniOffice' | 'requireOperator'>,
  handler: (ctx: Omit<RouteContext<TBody, TQuery>, 'actor'>) => Promise<NextResponse | Response>
) {
  return async (request: NextRequest, routeArgs?: NextRouteArgs): Promise<Response> => {
    try {
      if (options.rateLimit) await consume(options.rateLimit, clientIdentifier(request));

      // Validate before connecting, as in `route` above.
      const body = options.body ? await parseBody(request, options.body) : (undefined as TBody);
      const query = options.query ? parseQuery(request, options.query) : (undefined as TQuery);

      await connectDB();

      const params = routeArgs ? await routeArgs.params : {};

      return await handler({ request, body, query, params });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

async function parseBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw ApiError.badRequest('Expected a JSON body.');
  }
  return schema.parse(raw);
}

function parseQuery<T>(request: NextRequest, schema: ZodType<T>): T {
  const searchParams = new URL(request.url).searchParams;
  const raw: Record<string, string> = {};
  for (const [key, value] of searchParams) raw[key] = value;
  return schema.parse(raw);
}

/** Shorthand for a successful JSON response. */
export function ok<T>(data: T, init?: ResponseInit): NextResponse<T> {
  return NextResponse.json(data, init);
}

export function created<T>(data: T): NextResponse<T> {
  return NextResponse.json(data, { status: 201 });
}

/** Reusable cursor-free pagination inputs. */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type Pagination = z.infer<typeof paginationSchema>;

export function paginate({ page, limit }: Pagination) {
  return { skip: (page - 1) * limit, limit };
}

/** Ask for this many to learn whether there is another page, without counting everything. */
export const oneMore = ({ limit }: Pagination) => limit + 1;

/** A page cut from rows found with `oneMore`. */
export function pageFrom<T>({ page, limit }: Pagination, rows: T[]): { rows: T[]; pagination: { page: number; hasMore: boolean } } {
  return { rows: rows.slice(0, limit), pagination: { page, hasMore: rows.length > limit } };
}

export function pageMeta({ page, limit }: Pagination, total: number) {
  return { page, limit, total, hasMore: page * limit < total };
}
