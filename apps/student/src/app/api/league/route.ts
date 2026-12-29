import { ok, route } from '@campus/core/api/handler';
import { instituteNames } from '@campus/core/institutes/directory';
import { leagueOf } from '@campus/core/league/tables';
import { TIERS } from '@campus/core/league/tiers';
import { seenFrom } from '@campus/core/membership/access';
import User from '@campus/core/models/User';

/** The caller's table this week, with who sits at it. Only people who asked to be on the board are ever in it. */
export const GET = route({}, async ({ actor }) => {
  const league = await leagueOf(actor.id);
  if (!league) return ok({ optedIn: false as const });
  const people = league.table ? await User.find({ _id: { $in: league.table.rows.map(({ user }) => user) } }).select('name image campus batch portal course department years year senior role memberships streak').lean() : [];
  const nameOf = await instituteNames();
  const byId = new Map(people.map((person) => [String(person._id), seenFrom(league.campus, person)]));
  return ok({
    optedIn: true as const, tier: league.tier, tiers: TIERS, endsAt: league.endsAt, college: league.campus ? nameOf(league.campus) : '',
    table: league.table && {
      climb: league.table.climb, fall: league.table.fall,
      rows: league.table.rows.flatMap(({ user, xp, place }) => {
        const person = byId.get(user);
        return person ? [{ _id: user, name: person.name, image: person.image ?? '', course: person.course ?? '', year: person.year, streak: person.streak, xp, place, me: user === actor.id }] : [];
      }),
    },
  });
});
