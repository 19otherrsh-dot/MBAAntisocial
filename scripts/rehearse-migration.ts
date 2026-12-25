/**
 * Tries the pending database changes on a copy, so nothing is learned on the
 * real one:
 *
 *   npm run db:rehearse                    # copies the database in MONGODB_URI
 *   npm run db:rehearse -- --keep          # leaves the copy, to look at or point staging at
 *
 * It reads the source and never writes to it. The copy, `<name>-rehearsal`, is
 * made on the same server and dropped afterwards. On the copy it applies every
 * pending change, undoes the last batch, applies it again, and checks that no
 * account, college or membership was lost on the way.
 */
import './load-env';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '@campus/core/env';

const keep = process.argv.includes('--keep');
const root = path.join(__dirname, '..');
const BATCH = 1_000;

type Db = NonNullable<mongoose.Connection['db']>;

function check(label: string, passed: boolean) {
  console.log(`  ${passed ? 'ok  ' : 'FAIL'} ${label}`);
  if (!passed) process.exitCode = 1;
}

async function copy(from: Db, to: Db) {
  let documents = 0;
  for (const { name, type } of await from.listCollections().toArray()) {
    if (type !== 'collection' || name.startsWith('system.')) continue;
    await to.createCollection(name);
    let batch: mongoose.mongo.BSON.Document[] = [];
    const flush = async () => {
      if (batch.length) await to.collection(name).insertMany(batch, { ordered: false });
      documents += batch.length;
      batch = [];
    };
    for await (const document of from.collection(name).find()) {
      batch.push(document);
      if (batch.length === BATCH) await flush();
    }
    await flush();
  }
  return documents;
}

/** Everything about an account that must survive: who they are, and where they belong. */
async function accounts(db: Db) {
  const rows = await db.collection('users').find({}, { projection: { email: 1, campus: 1, role: 1, batch: 1, year: 1, points: 1 } }).sort({ _id: 1 }).toArray();
  return JSON.stringify(rows);
}

/**
 * Where everyone belongs, and as what. Undoing rebuilds a home membership from
 * the account, so its internal id is new; nothing a person would notice is.
 */
async function memberships(db: Db) {
  const FIELDS = ['campus', 'role', 'batch', 'portal', 'course', 'department', 'years', 'year', 'senior', 'alumniConfirmedAt', 'suspendedAt', 'suspensionReason'];
  const rows = await db.collection('users').find({}, { projection: { memberships: 1 } }).sort({ _id: 1 }).toArray();
  return JSON.stringify(
    rows.map(({ _id, memberships: held = [] }) => [
      _id,
      held.map((membership: Record<string, unknown>) => FIELDS.map((field) => membership[field] ?? null)).sort((a: unknown[], b: unknown[]) => (String(a[0]) < String(b[0]) ? -1 : 1)),
    ])
  );
}

(async () => {
  const connection = await mongoose.createConnection(env.MONGODB_URI, { dbName: env.MONGODB_DB_NAME }).asPromise();
  const source = connection.db!;
  const name = `${source.databaseName}-rehearsal`;
  const target = connection.useDb(name).db!;
  try {
    if ((await target.listCollections().toArray()).length > 0) {
      throw new Error(`There is already a database called ${name}. Look at it, then drop it yourself before trying again.`);
    }
    const migrate = (command: 'up' | 'down') =>
      execFileSync(process.execPath, [path.join(root, 'node_modules/migrate-mongo/bin/migrate-mongo.js'), command, '-f', 'migrate-mongo-config.cjs'], {
        cwd: root, stdio: 'inherit', env: { ...process.env, MONGODB_DB_NAME: name },
      });

    console.log(`Copying ${source.databaseName} to ${name}...`);
    try {
      console.log(`  ${(await copy(source, target)).toLocaleString('en-IN')} records`);
      const before = await accounts(target);
      const total = await target.collection('users').countDocuments();

      console.log('Applying the changes');
      migrate('up');
      check('every account is as it was', (await accounts(target)) === before);
      check('everyone belongs to a college', (await target.collection('users').countDocuments({ 'memberships.0': { $exists: true } })) === total);
      const keys = await target.collection('institutes').distinct('key');
      check('every college people belong to has a record', (await target.collection('users').countDocuments({ 'memberships.campus': { $nin: keys } })) === 0);
      const joined = await memberships(target);

      console.log('Undoing the last one');
      migrate('down');
      check('every account is still as it was', (await accounts(target)) === before);

      console.log('Applying it again');
      migrate('up');
      check('everyone belongs where they did, as what they were', (await memberships(target)) === joined);
      console.log(process.exitCode ? '\nDo not run this on the real database yet.' : '\nSafe to run on the real database: npm run db:migrate');
    } finally {
      if (keep) console.log(`The copy is in ${name}.`);
      else await connection.useDb(name).dropDatabase();
    }
  } finally {
    await connection.close();
  }
})().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
