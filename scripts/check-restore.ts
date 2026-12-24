/**
 * Checks a restored backup, because a backup nobody has restored is a hope.
 *
 *   RESTORED_MONGODB_URI=mongodb+srv://… npm run db:check-restore
 *
 * Restore the backup to a separate database first, never over the live one.
 * This only reads, from both: the restored copy, and the live database in
 * MONGODB_URI to compare it with. If the live one is gone, add `-- --alone`.
 *
 * Settings:
 *   RESTORED_MONGODB_URI   the restored copy
 *   RESTORED_DB_NAME       its name, when the address does not have one
 *
 * DATA_ENCRYPTION_KEY has to be the live one: whether it still opens what the
 * backup holds is half of what this is for.
 */
import './load-env';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '@campus/core/env';
import { open } from '@campus/core/security/secret-box';

type Db = NonNullable<mongoose.Connection['db']>;
interface Check {
  name: string;
  /** What is wrong, one line each. Nothing means it passed. */
  run(restored: Db, live: Db | null): Promise<string[]>;
}

const collectionsOf = async (db: Db) => (await db.listCollections({}, { nameOnly: true }).toArray()).map(({ name }) => name).filter((name) => !name.startsWith('system.')).sort();

/** When the newest record in the copy was made: anything later would be lost. */
async function takenAt(db: Db): Promise<Date> {
  const newest = await Promise.all((await collectionsOf(db)).map(async (name) => (await db.collection(name).find({ _id: { $type: 'objectId' } }).sort({ _id: -1 }).limit(1).project({ _id: 1 }).toArray())[0]?._id as mongoose.mongo.ObjectId | undefined));
  return new Date(Math.max(0, ...newest.map((id) => id?.getTimestamp().getTime() ?? 0)));
}

/** Kept only for a while, so an older copy holds more or fewer of them for no bad reason. */
async function expiring(db: Db): Promise<Set<string>> {
  const found = await Promise.all((await collectionsOf(db)).map(async (name) => ((await db.collection(name).indexes()).some((index) => index.expireAfterSeconds !== undefined) ? name : '')));
  return new Set(found.filter(Boolean));
}

/** Values stored encrypted. A new one belongs here. */
const SEALED: ReadonlyArray<[collection: string, field: string]> = [
  ['users', 'twoFactor.secret'],
  ['calendarconnections', 'refreshToken'],
  ['paymentaccounts', 'keySecret'],
  ['paymentaccounts', 'webhookSecret'],
  ['gifts', 'donor.idSealed'], ['pledges', 'donor.idSealed'],
];
/** Records that mean nothing without another. */
const POINTS_TO: ReadonlyArray<[collection: string, field: string, target: string, key: string]> = [
  ['users', 'campus', 'institutes', 'key'],
  ['alumniprofiles', 'user', 'users', '_id'],
  ['eventbookings', 'event', 'alumnievents', '_id'],
  ['refunds', 'payment', 'payments', '_id'],
  ['invoices', 'payment', 'payments', '_id'],
  ['referralrequests', 'opening', 'referralopenings', '_id'],
  ['gifts', 'appeal', 'appeals', '_id'], ['gifts', 'payment', 'payments', '_id'], ['pledges', 'appeal', 'appeals', '_id'],
];

const at = (document: Record<string, unknown>, field: string) => field.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], document);

/** What an index is on. A text index does not say which fields, but there is only ever one in a collection. */
const shapeOf = (keys: Record<string, unknown>) => ('_fts' in keys || Object.values(keys).includes('text') ? 'text search' : Object.keys(keys).join(', '));
const indexesOf = async (db: Db, name: string) => new Set((await db.collection(name).indexes().catch(() => [])).map(({ key }) => shapeOf(key)));

const CHECKS: readonly Check[] = [
  {
    name: 'there are people in it',
    run: async (restored) => ((await restored.collection('users').countDocuments()) > 0 ? [] : ['no accounts at all']),
  },
  {
    name: 'nothing older than the backup is missing',
    async run(restored, live) {
      if (!live) return [];
      const [upTo, temporary] = [await takenAt(restored), await expiring(live)];
      // Deleted since then is fine, so the copy may have more. It must not have fewer.
      const before: mongoose.mongo.Filter<mongoose.mongo.BSON.Document> = { $or: [{ _id: { $lte: mongoose.mongo.ObjectId.createFromTime(Math.floor(upTo.getTime() / 1000)) } }, { _id: { $not: { $type: 'objectId' } } }] };
      const lines = await Promise.all(
        (await collectionsOf(live)).filter((name) => !temporary.has(name)).map(async (name) => {
          const [here, there] = await Promise.all([restored.collection(name).countDocuments(before), live.collection(name).countDocuments(before)]);
          return here < there ? `${name}: ${here} of ${there}` : '';
        })
      );
      return lines.filter(Boolean);
    },
  },
  {
    name: 'every index is there, including the ones that stop duplicates',
    async run(restored, live) {
      const missing: string[] = [];
      for (const model of Object.values(mongoose.models)) {
        const { name } = model.collection;
        const [copy, original] = await Promise.all([indexesOf(restored, name), live && indexesOf(live, name)]);
        for (const [keys] of model.schema.indexes()) {
          const index = shapeOf(keys);
          if (!copy.has(index)) missing.push(`${name}: ${index}${original && !original.has(index) ? ' (missing from the live one too: run npm run db:indexes on it)' : ''}`);
        }
      }
      return missing;
    },
  },
  {
    name: 'records still lead to each other',
    async run(restored) {
      const lines = await Promise.all(
        POINTS_TO.map(async ([from, field, to, key]) => {
          const [row] = await restored.collection(from).aggregate([
            { $match: { [field]: { $exists: true } } },
            { $lookup: { from: to, localField: field, foreignField: key, pipeline: [{ $project: { _id: 1 } }], as: 'found' } },
            { $match: { found: { $size: 0 } } },
            { $count: 'lost' },
          ]).toArray();
          return row ? `${from}: ${row.lost} without their ${to}` : '';
        })
      );
      return lines.filter(Boolean);
    },
  },
  {
    name: 'the encryption key opens what is stored',
    async run(restored) {
      const lines = await Promise.all(
        SEALED.map(async ([name, field]) => {
          const rows = await restored.collection(name).find({ [field]: { $type: 'string', $ne: '' } }).project({ [field]: 1 }).toArray();
          const shut = rows.filter((row) => open(String(at(row, field))) === null).length;
          return shut ? `${name}: ${shut} of ${rows.length} do not open. Is DATA_ENCRYPTION_KEY the live one?` : '';
        })
      );
      return lines.filter(Boolean);
    },
  },
];

(async () => {
  const address = process.env.RESTORED_MONGODB_URI;
  const alone = process.argv.includes('--alone');
  if (!address) throw new Error('Set RESTORED_MONGODB_URI to the restored copy.');
  const name = process.env.RESTORED_DB_NAME || undefined;
  const readOnly = { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 15_000 };
  const restored = await mongoose.createConnection(address, { ...readOnly, dbName: name }).asPromise();
  const live = alone ? null : await mongoose.createConnection(env.MONGODB_URI, { ...readOnly, dbName: env.MONGODB_DB_NAME }).asPromise();
  try {
    if (live && live.host === restored.host && live.port === restored.port && live.name === restored.name) throw new Error('RESTORED_MONGODB_URI is the live database. Restore the backup somewhere else.');
    const models = path.join(__dirname, '../packages/core/src/models');
    for (const file of readdirSync(models).filter((entry) => entry.endsWith('.ts'))) await import(path.join(models, file));

    console.log(`Checking ${restored.name}${live ? ` against ${live.name}` : ' on its own'}\n`);
    for (const check of CHECKS) {
      const problems = await check.run(restored.db!, live?.db ?? null);
      console.log(`  ${problems.length ? 'FAIL' : 'ok  '} ${check.name}`);
      for (const problem of problems) console.log(`         ${problem}`);
      if (problems.length) process.exitCode = 1;
    }
    const newest = await takenAt(restored.db!);
    console.log(`\nIts newest record is from ${newest.toISOString()}. Going back to it would lose everything after that.`);
    console.log(process.exitCode ? 'This backup is not good enough to go back to.' : 'This backup can be gone back to. Write down the date and how long it took.');
  } finally {
    await Promise.all([restored.close(), live?.close()]);
  }
})().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
