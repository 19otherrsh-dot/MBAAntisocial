/** Interview questions and resources keep the words they are found by, so that the beginning of one is enough. Safe to run again. */
const COMMON = new Set('a an and are as at be but by for from had has have how i if in into is it its me my of on or our so than that the their them then there they this to was we were what when which who why will with would you your'.split(' '));
const wordsIn = (parts) => [...new Set(parts.flat().filter((part) => typeof part === 'string').flatMap((text) =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter((word) => word.length > 1 && word.length <= 40)))].filter((word) => !COMMON.has(word)).slice(0, 400);

const SEARCHED = { interviewquestions: ['question', 'company', 'role', 'tags', 'guidance'], resources: ['title', 'course', 'professor', 'tags', 'description'] };
const AT_ONCE = 500;

module.exports = {
  async up(db) {
    for (const [name, fields] of Object.entries(SEARCHED)) {
      const rows = db.collection(name).find({ words: { $exists: false } }, { projection: Object.fromEntries(fields.map((field) => [field, 1])), batchSize: AT_ONCE });
      let writes = [];
      const write = async () => { if (writes.length) await db.collection(name).bulkWrite(writes, { ordered: false }); writes = []; };
      for await (const row of rows) {
        writes.push({ updateOne: { filter: { _id: row._id }, update: { $set: { words: wordsIn(fields.map((field) => row[field])) } } } });
        if (writes.length === AT_ONCE) await write();
      }
      await write();
    }
  },
  async down(db) {
    for (const name of Object.keys(SEARCHED)) await db.collection(name).updateMany({}, { $unset: { words: 1 } });
  },
};
