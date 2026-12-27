/** Working through lists too long to hold at once, or to do one at a time. */

/** Whatever a source gives, a few hundred at a time. For a database cursor, so that a long answer is never all in memory. */
export async function* chunksOf<T>(source: AsyncIterable<T> | Iterable<T>, size = 500): AsyncGenerator<T[]> {
  let chunk: T[] = [];
  for await (const item of source) {
    chunk.push(item);
    if (chunk.length === size) {
      yield chunk;
      chunk = [];
    }
  }
  if (chunk.length) yield chunk;
}

/** Does something for each, a few at once: enough not to wait on every one, and not so many as to flood the database. */
export async function inParallel<T>(items: readonly T[], most: number, work: (item: T) => Promise<unknown>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(most, items.length) }, async () => {
      while (next < items.length) await work(items[next++]);
    })
  );
}

/** The same, keeping what each gave, in order. */
export async function mapInParallel<T, R>(items: readonly T[], most: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  await inParallel(items.map((item, index) => ({ item, index })), most, async ({ item, index }) => { results[index] = await work(item); });
  return results;
}

/** Everything from a source, for where there is known to be little. */
export async function allOf<T>(source: AsyncIterable<T[]>): Promise<T[]> {
  const all: T[] = [];
  for await (const chunk of source) all.push(...chunk);
  return all;
}
