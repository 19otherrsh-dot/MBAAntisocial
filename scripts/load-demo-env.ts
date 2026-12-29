/**
 * Where the demo college goes. With a `.env.demo`, there and nowhere else:
 * nothing is taken from the settings for working on this computer, so the two
 * cannot be mixed up. Without one, the same as every other script.
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';

const root = path.join(__dirname, '..');
const own = path.join(root, '.env.demo');
if (existsSync(own)) {
  config({ path: own, quiet: true });
  // Has to be there, and nothing here signs anything with it.
  process.env.AUTH_SECRET ??= randomBytes(32).toString('hex');
} else config({ path: [path.join(root, '.env.local'), path.join(root, '.env')], quiet: true });
