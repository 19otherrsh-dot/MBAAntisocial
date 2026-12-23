/**
 * Builds every index the schemas declare, and drops ones they no longer do.
 *
 * Mongoose builds indexes on first use, which is fine on a laptop but means a
 * production deploy can serve requests before the unique indexes that stop
 * double rewards exist. Run this once per deploy, before traffic:
 *
 *   npm run db:indexes
 */
import './load-env';
import mongoose from 'mongoose';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import connectDB from '@campus/core/mongodb';

(async () => {
  // Every model in packages/core/src/models, so a new one cannot be left out by accident.
  const dir = path.join(__dirname, '../packages/core/src/models');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts')).sort()) {
    await import(path.join(dir, file));
  }
  await connectDB();
  for (const model of Object.values(mongoose.models)) {
    const dropped = await model.syncIndexes();
    console.log(`${model.modelName.padEnd(18)} ok${dropped.length ? ` (dropped ${dropped.join(', ')})` : ''}`);
  }
  await mongoose.disconnect();
})().catch(async (error) => {
  console.error('Index sync failed:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
