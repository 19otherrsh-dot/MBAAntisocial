/**
 * Payments now say which of a college's accounts they belong to, because
 * foreign gifts have to be kept apart. Everything until now is in the main one.
 */
const HAVE = ['paymentaccounts', 'payments', 'refunds'];

module.exports = {
  async up(db) {
    for (const name of HAVE) await db.collection(name).updateMany({ fund: { $exists: false } }, { $set: { fund: 'main' } });
  },
  async down(db) {
    for (const name of HAVE) await db.collection(name).updateMany({ fund: 'main' }, { $unset: { fund: 1 } });
  },
};
