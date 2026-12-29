import { readdirSync } from 'node:fs';
import path from 'node:path';
import mongoose, { type Model } from 'mongoose';

/** Every model in packages/core/src/models, so that a new one cannot be left out by accident. */
export async function everyModel(): Promise<Array<Model<unknown>>> {
  const dir = path.join(__dirname, '../packages/core/src/models');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts')).sort()) await import(path.join(dir, file));
  return Object.values(mongoose.models);
}
