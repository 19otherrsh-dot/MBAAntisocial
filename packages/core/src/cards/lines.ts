/**
 * Reads cards typed or pasted one to a line: question, then a tab, "::" or
 * " | ", then the answer. Copying two columns from a spreadsheet gives tabs. Pure.
 */
export function cardsFrom(text: string): { cards: Array<{ front: string; back: string }>; skipped: number } {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const cards = lines.flatMap((line) => {
    const [front, ...rest] = line.split(/\t|\s*::\s*|\s+\|\s+/);
    const back = rest.join(' ').trim();
    return front?.trim() && back ? [{ front: front.trim().slice(0, 500), back: back.slice(0, 1500) }] : [];
  });
  return { cards, skipped: lines.length - cards.length };
}
