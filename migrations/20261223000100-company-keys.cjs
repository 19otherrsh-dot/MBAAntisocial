/**
 * Company names now reduce to a shared key more thoroughly ("Bain & Company"
 * and "Bain" meet; "Boston Consulting Group" is BCG), and offers and contacts
 * carry the key too, so a company page can gather all of them.
 *
 * The rules are copied here rather than imported: a migration must keep doing
 * what it did on the day it was written, whatever `src/lib/company.ts` says
 * later.
 */
const LEGAL_WORDS = /\b(pvt|private|ltd|limited|inc|llp|llc|co|company|group|india)\b/g;
const ALIASES = {
  bostonconsulting: 'bcg',
  hindustanunilever: 'hul',
  procterandgamble: 'pandg',
  proctergamble: 'pandg',
  tataconsultancyservices: 'tcs',
  jpmorganchase: 'jpmorgan',
  jpmc: 'jpmorgan',
  americanexpress: 'amex',
  goldmansachs: 'goldman',
  ernstandyoung: 'ey',
  pricewaterhousecoopers: 'pwc',
  larsenandtoubro: 'landt',
  mahindraandmahindra: 'mandm',
  adityabirlacapital: 'abcapital',
};

function companyKeyOf(name) {
  const key = String(name ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(LEGAL_WORDS, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/( |^)and$/, '')
    .replace(/ /g, '');
  return Object.hasOwn(ALIASES, key) ? ALIASES[key] : key;
}

module.exports = {
  companyKeyOf,

  async up(db) {
    for (const name of ['applications', 'interviewquestions', 'offers', 'contacts']) {
      const collection = db.collection(name);
      const rows = collection.find({}, { projection: { company: 1, companyKey: 1 } });
      for await (const row of rows) {
        const companyKey = companyKeyOf(row.company);
        // A name that keys to nothing keeps whatever it had.
        if (row.companyKey === companyKey || (!companyKey && row.companyKey)) continue;
        try {
          await collection.updateOne({ _id: row._id }, { $set: { companyKey } });
        } catch (error) {
          // Someone tracks "Bain" and "Bain & Company" for the same role as two
          // rows. Neither is deleted; the second keeps its old key.
          if (error.code !== 11000) throw error;
        }
      }
    }
  },

  async down(db) {
    // The old keys were a stricter spelling of the same names, so the app still
    // works with the new ones. Only the added fields are removed.
    for (const name of ['offers', 'contacts']) {
      await db.collection(name).updateMany({}, { $unset: { companyKey: 1 } });
    }
  },
};
