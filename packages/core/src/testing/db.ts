import { after, before, test } from 'node:test';
import mongoose from 'mongoose';

/** Integration tests run only when there is a throwaway MongoDB to use. */
export const databaseAvailable = Boolean(process.env.TEST_MONGODB_URI);
export const it = databaseAvailable ? test : test.skip;

/**
 * Gives a test file a database of its own. Files run in parallel, and each
 * drops its database, so sharing one would have them deleting each other's rows.
 */
export function isolatedDatabase(name: string, load: () => Promise<unknown>): void {
  const database = `mba-antisocial-test-${name}`;
  process.env.MONGODB_DB_NAME = database;
  before(async () => {
    if (!databaseAvailable) return;
    await load();
    // `env` may have been read already, by something the test file imports at the top.
    ((await import('../env')).env as { MONGODB_DB_NAME?: string }).MONGODB_DB_NAME = database;
    const connectDB = (await import('../mongodb')).default;
    await connectDB();
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
  });
  after(async () => {
    if (!databaseAvailable) return;
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}
