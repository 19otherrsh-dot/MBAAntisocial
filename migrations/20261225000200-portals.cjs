/**
 * People now have a field of study, and an account says how far along they are
 * rather than only first or second year. Everyone until now is on a two-year
 * management course, and so is everything they have written or shared.
 *
 * Only adds fields, so the previous release keeps working against a migrated
 * database. `down` takes them away again.
 */
const STUDIES = { portal: 'management', course: '', department: '', years: 2 };
const NEW = [...Object.keys(STUDIES), 'senior'];

module.exports = {
  async up(db) {
    const users = db.collection('users');
    const senior = (year) => ({ $gte: [{ $ifNull: [year, 1] }, 2] });
    await users.updateMany({ portal: { $exists: false } }, [
      {
        $set: {
          ...STUDIES,
          senior: senior('$year'),
          memberships: {
            $map: { input: { $ifNull: ['$memberships', []] }, as: 'held', in: { $mergeObjects: [{ ...STUDIES, senior: senior('$$held.year') }, '$$held'] } },
          },
        },
      },
    ]);
    for (const name of ['posts', 'resources']) await db.collection(name).updateMany({ portal: { $exists: false } }, { $set: { portal: 'management' } });
  },
  async down(db) {
    const gone = Object.fromEntries(NEW.flatMap((field) => [[field, ''], [`memberships.$[].${field}`, '']]));
    await db.collection('users').updateMany({ 'memberships.0': { $exists: true } }, { $unset: gone });
    await db.collection('users').updateMany({ portal: { $exists: true } }, { $unset: Object.fromEntries(NEW.map((field) => [field, ''])) });
    for (const name of ['posts', 'resources']) await db.collection(name).updateMany({}, { $unset: { portal: '' } });
    // The previous release does not know this one, and must not show it to the whole college.
    await db.collection('posts').updateMany({ audience: 'portal' }, { $set: { hiddenAt: new Date(), hiddenReason: 'Written for one field' } });
  },
};
