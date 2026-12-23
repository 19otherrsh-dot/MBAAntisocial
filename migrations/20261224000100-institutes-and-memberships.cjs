/**
 * Colleges become records, and people become members of them.
 *
 * Every college in the original list, and any other name found on an account,
 * gets a record whose `key` is the name already stored on all its data. Every
 * account gets one membership holding the college, role, batch and standing it
 * already had. Nothing existing is changed or removed, so the previous release
 * keeps working against a migrated database.
 *
 * `down` sets the new data aside in `*_archive` collections rather than
 * deleting it, and `up` brings it back, so a second college someone joined, or
 * a college created on the Platform page, survives a round trip.
 */
const ORIGINAL = [
  'IIM Ahmedabad', 'IIM Bangalore', 'IIM Calcutta', 'IIM Lucknow', 'IIM Kozhikode', 'IIM Indore',
  'XLRI Jamshedpur', 'FMS Delhi', 'ISB Hyderabad', 'MDI Gurgaon', 'SPJIMR Mumbai', 'JBIMS Mumbai',
  'IIFT Delhi', 'NMIMS Mumbai', 'SIBM Pune', 'SCMHRD Pune', 'IMT Ghaziabad', 'Great Lakes Chennai', 'Other',
];
const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'college';
const exists = async (db, name) => (await db.listCollections({ name }).toArray()).length > 0;

/** The one membership an account already implies. Absent fields stay absent. */
const HOME = {
  _id: '$_id',
  campus: '$campus',
  role: { $ifNull: ['$role', 'student'] },
  batch: '$batch',
  year: '$year',
  joinedAt: { $ifNull: ['$createdAt', '$$NOW'] },
  alumniConfirmedAt: '$alumniConfirmedAt',
  alumniConfirmedBy: '$alumniConfirmedBy',
  suspendedAt: '$suspendedAt',
  suspendedBy: '$suspendedBy',
  suspensionReason: { $ifNull: ['$suspensionReason', ''] },
};

module.exports = {
  async up(db) {
    const institutes = db.collection('institutes');
    if (await exists(db, 'institutes_archive')) {
      for await (const institute of db.collection('institutes_archive').find()) {
        await institutes.updateOne({ key: institute.key }, { $setOnInsert: institute }, { upsert: true });
      }
    }

    const inUse = (await db.collection('users').distinct('campus')).filter(Boolean);
    const taken = new Set(await institutes.distinct('slug'));
    for (const key of new Set([...ORIGINAL, ...inUse])) {
      if (await institutes.findOne({ key })) continue;
      let slug = slugOf(key);
      for (let n = 2; taken.has(slug); n += 1) slug = `${slugOf(key).slice(0, 55)}-${n}`;
      taken.add(slug);
      const now = new Date();
      await institutes.insertOne({
        key, name: key, slug, emailDomains: [], openSignup: true, hosts: [], branding: { logoUrl: '', colour: '' },
        programmes: [], departments: [], apps: { student: true, alumni: false }, plan: 'pilot', limits: {},
        status: 'active', createdAt: now, updatedAt: now,
      });
    }

    const users = db.collection('users');
    await users.updateMany({ 'memberships.0': { $exists: false } }, [{ $set: { memberships: [HOME] } }]);

    if (await exists(db, 'memberships_archive')) {
      for await (const { _id, others } of db.collection('memberships_archive').find()) {
        for (const membership of others) {
          await users.updateOne({ _id, 'memberships.campus': { $ne: membership.campus } }, { $push: { memberships: membership } });
        }
      }
    }

    // Restored, so a later round trip starts from what is true then.
    for (const name of ['institutes_archive', 'memberships_archive']) {
      if (await exists(db, name)) await db.collection(name).drop();
    }
  },

  async down(db) {
    const users = db.collection('users');
    // The home membership is already on the account; only the others need keeping.
    const archive = db.collection('memberships_archive');
    for await (const user of users.find({ 'memberships.1': { $exists: true } }, { projection: { campus: 1, memberships: 1 } })) {
      const others = user.memberships.filter((membership) => membership.campus !== user.campus);
      await archive.replaceOne({ _id: user._id }, { others }, { upsert: true });
    }
    for await (const institute of db.collection('institutes').find()) {
      await db.collection('institutes_archive').replaceOne({ _id: institute._id }, institute, { upsert: true });
    }
    await users.updateMany({}, { $unset: { memberships: 1 } });
    if (await exists(db, 'institutes')) await db.collection('institutes').drop();
  },
};
