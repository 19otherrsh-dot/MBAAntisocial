/** Alumni profiles keep the words they are found by, what everyone may read apart from where someone works. Safe to run again. */
const wordsIn = (parts) => [...new Set(parts.flat().filter((part) => typeof part === 'string').flatMap((text) =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter((word) => word.length > 1 && word.length <= 40)))].slice(0, 400);

const OPEN = ['name', 'programme', 'department', 'city', 'industry', 'skills'];
const WORK = ['employer', 'jobTitle'];
const AT_ONCE = 500;

module.exports = {
  async up(db) {
    const profiles = db.collection('alumniprofiles');
    const rows = profiles.find({ workWords: { $exists: false } }, { projection: Object.fromEntries([...OPEN, ...WORK].map((field) => [field, 1])), batchSize: AT_ONCE });
    let writes = [];
    const write = async () => { if (writes.length) await profiles.bulkWrite(writes, { ordered: false }); writes = []; };
    for await (const row of rows) {
      const $set = { words: wordsIn(OPEN.map((field) => row[field])), workWords: wordsIn(WORK.map((field) => row[field])) };
      writes.push({ updateOne: { filter: { _id: row._id }, update: { $set } } });
      if (writes.length === AT_ONCE) await write();
    }
    await write();
  },
  async down(db) {
    await db.collection('alumniprofiles').updateMany({}, { $unset: { words: 1, workWords: 1 } });
  },
};
