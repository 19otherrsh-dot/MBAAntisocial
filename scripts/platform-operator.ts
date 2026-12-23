/**
 * Decides who runs the platform (creates colleges, sets limits):
 *
 *   npm run platform:grant -- someone@example.com
 *   npm run platform:revoke -- someone@example.com
 *
 * They need an account first, and two-step verification before the page opens.
 */
import './load-env';
import mongoose from 'mongoose';
import connectDB from '@campus/core/mongodb';
import { setOperator } from '@campus/core/platform/operators';

const [action, email] = process.argv.slice(2);

(async () => {
  if (!['grant', 'revoke'].includes(action) || !email) throw new Error('Usage: npm run platform:grant -- someone@example.com');
  await connectDB();
  const { name, changed } = await setOperator(email, action === 'grant');
  console.log(
    !changed ? `Nothing to change for ${name}.`
      : action === 'grant' ? `${name} now runs the platform. They will find it at /platform.` : `${name} no longer runs the platform.`
  );
})()
  .catch((error: Error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
