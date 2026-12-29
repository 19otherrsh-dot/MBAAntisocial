import type { Model } from 'mongoose';

/** Straight into the collection, a few thousand at a time, with the model filling in what it always would and refusing what it would refuse. What it does on saving is left out. */
export async function insert<T>(model: Model<T>, documents: readonly object[], size = 2_000): Promise<void> {
  // Saving is what usually writes these down.
  const now = new Date();
  const dated = ['createdAt', 'updatedAt'].filter((field) => model.schema.path(field));
  for (let i = 0; i < documents.length; i += size) {
    const rows = await Promise.all(documents.slice(i, i + size).map(async (document) => {
      const made = new model(document);
      await made.validate();
      const row = made.toObject({ depopulate: true }) as Record<string, unknown>;
      for (const field of dated) row[field] ??= row.createdAt ?? now;
      return row;
    }));
    await model.collection.insertMany(rows as never, { ordered: false });
  }
}
