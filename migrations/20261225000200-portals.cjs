/**
 * People now have a field of study, and an account says how far along they are
 * rather than only first or second year. Everyone until now is on a two-year
 * management course, and so is everything they have written or shared.
 *
 * Only adds fields, which the previous release ignores, so `down` leaves them:
 * what people picked is still there if this is applied again. It hides what was
 * written for one field, because the previous release would show it to the whole
 * college, and `up` brings that back.
 */
const STUDIES = { portal: 'management', course: '', department: '', years: 2 };
const SET_ASIDE = 'Written for one field, which this release cannot keep to';

module.exports = {
  async up(db) {
    const senior = (year) => ({ $gte: [{ $ifNull: [year, 1] }, 2] });
    const older = { $or: [{ portal: { $exists: false } }, { memberships: { $elemMatch: { portal: { $exists: false } } } }] };
    await db.collection('users').updateMany(older, [
      {
        $set: {
          // Whatever is there already wins.
          ...Object.fromEntries(Object.entries(STUDIES).map(([field, value]) => [field, { $ifNull: [`$${field}`, value] }])),
          senior: { $ifNull: ['$senior', senior('$year')] },
          memberships: {
            $map: { input: { $ifNull: ['$memberships', []] }, as: 'held', in: { $mergeObjects: [{ ...STUDIES, senior: senior('$$held.year') }, '$$held'] } },
          },
        },
      },
    ]);
    for (const name of ['posts', 'resources']) {
      await db.collection(name).updateMany({ portal: { $exists: false } }, { $set: { portal: 'management' } });
    }
    await db.collection('posts').updateMany({ hiddenReason: SET_ASIDE }, { $unset: { hiddenAt: '' }, $set: { hiddenReason: '' } });
  },
  async down(db) {
    await db.collection('posts').updateMany({ audience: 'portal', hiddenAt: { $exists: false } }, { $set: { hiddenAt: new Date(), hiddenReason: SET_ASIDE } });
  },
};
