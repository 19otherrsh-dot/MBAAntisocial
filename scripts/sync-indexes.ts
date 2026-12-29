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
import connectDB from '@campus/core/mongodb';
import { everyModel } from './models';

(async () => {
  const models = await everyModel();
  await connectDB();
  for (const model of models) {
    const dropped = await model.syncIndexes();
    console.log(`${model.modelName.padEnd(18)} ok${dropped.length ? ` (dropped ${dropped.join(', ')})` : ''}`);
  }
  await mongoose.disconnect();
})().catch(async (error) => {
  console.error('Index sync failed:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
