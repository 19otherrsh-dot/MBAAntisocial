import mongoose from 'mongoose';

/** Read whole on purpose: one short row for each college or price, however many people there are. */
const SHORT = new Set(['institutes', 'platformbillings', 'offerings']);

interface Noted {
  ns: string;
  op: string;
  planSummary?: string;
  docsExamined?: number;
  command?: { filter?: unknown; q?: unknown; pipeline?: unknown[]; query?: unknown };
}

/** Has the database take notes while `visit` runs, and gives back what it noted. */
async function notesOf(uri: string, visit: () => Promise<unknown>): Promise<Noted[]> {
  const connection = await mongoose.createConnection(uri).asPromise();
  const db = connection.db!;
  try {
    await db.command({ profile: 0 });
    await db.collection('system.profile').drop().catch(() => {});
    await db.command({ profile: 2 });
    try {
      await visit();
    } finally {
      await db.command({ profile: 0 });
    }
    return (await db.collection('system.profile').find().toArray()) as unknown as Noted[];
  } finally {
    await connection.close();
  }
}
const collectionOf = ({ ns }: Noted) => ns.slice(ns.indexOf('.') + 1);

/**
 * Every read that went through a whole collection because no index served it.
 * That is quick with the few rows a test has and very slow with a real
 * college's, so nothing else notices until there are many people.
 */
export async function wholeReads(uri: string, visit: () => Promise<void>): Promise<string[]> {
  const found = (await notesOf(uri, visit)).filter(({ planSummary }) => planSummary?.includes('COLLSCAN')).flatMap((note) => {
    const name = collectionOf(note);
    const { command } = note;
    if (name.startsWith('system.') || SHORT.has(name)) return [];
    return [`${name}: ${JSON.stringify(command?.filter ?? command?.pipeline?.[0] ?? command?.query ?? command?.q ?? {}).slice(0, 200)}`];
  });
  return [...new Set(found)].sort();
}

/**
 * How many rows of a collection were looked at, in the test file's own
 * database. An index can serve a read and still be the wrong one: everyone at
 * a college, to find the few asked for.
 */
export async function rowsLookedAt(collection: string, visit: () => Promise<unknown>): Promise<number> {
  const uri = Object.assign(new URL(process.env.TEST_MONGODB_URI!), { pathname: `/${mongoose.connection.name}` }).href;
  return (await notesOf(uri, visit)).filter((note) => collectionOf(note) === collection).reduce((sum, { docsExamined = 0 }) => sum + docsExamined, 0);
}
