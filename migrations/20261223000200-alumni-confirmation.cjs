/**
 * Posting referrals now needs staff to have confirmed that someone is an alum.
 * People an admin personally gave the alumni role to are already vouched for;
 * the audit log says who they are. Everyone who only ticked the box at sign-up
 * waits for an admin (Admin → People → Unconfirmed alumni).
 */
module.exports = {
  async up(db) {
    const granted = db
      .collection('auditlogs')
      .find({ action: 'role.changed', 'detail.to': 'alumni' }, { projection: { targetId: 1, actor: 1, createdAt: 1 } });
    const { ObjectId } = require('mongodb');
    for await (const entry of granted) {
      if (!ObjectId.isValid(entry.targetId)) continue;
      await db.collection('users').updateOne(
        { _id: new ObjectId(entry.targetId), role: 'alumni', alumniConfirmedAt: { $exists: false } },
        { $set: { alumniConfirmedAt: entry.createdAt, alumniConfirmedBy: entry.actor } }
      );
    }
  },
  async down(db) {
    await db.collection('users').updateMany({}, { $unset: { alumniConfirmedAt: 1, alumniConfirmedBy: 1 } });
  },
};
