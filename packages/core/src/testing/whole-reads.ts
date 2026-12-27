import mongoose from 'mongoose';

/** Read whole on purpose: one short row for each college or price, however many people there are. */
const SHORT = new Set(['institutes', 'platformbillings', 'offerings']);

interface Noted {
  ns: string;
  op: string;
  planSummary?: string;
  command?: { filter?: unknown; q?: unknown; pipeline?: unknown[]; query?: unknown };
}

/**
 * Has the database take notes while `visit` runs, and gives back every read
 * that went through a whole collection because no index served it. That is quick
 * with the few rows a test has and very slow with a real college's, so nothing
 * else notices until there are many people.
 */
export async function wholeReads(uri: string, visit: () => Promise<void>): Promise<string[]> {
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
    const noted = (await db.collection('system.profile').find({ planSummary: /COLLSCAN/ }).toArray()) as unknown as Noted[];
    const found = noted.flatMap(({ ns, command }) => {
      const name = ns.slice(ns.indexOf('.') + 1);
      if (name.startsWith('system.') || SHORT.has(name)) return [];
      return [`${name}: ${JSON.stringify(command?.filter ?? command?.pipeline?.[0] ?? command?.query ?? command?.q ?? {}).slice(0, 200)}`];
    });
    return [...new Set(found)].sort();
  } finally {
    await connection.close();
  }
}
