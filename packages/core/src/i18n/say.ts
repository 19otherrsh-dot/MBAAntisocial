/** English on the left, what to say instead on the right. */
export type Phrases = Readonly<Record<string, string>>;
export type Values = Readonly<Record<string, string | number>>;
export type Say = (english: string, values?: Values) => string;

const fill = (text: string, values: Values): string => text.replace(/\{(\w+)\}/g, (gap, name: string) => (name in values ? String(values[name]) : gap));

/**
 * Says something in whatever language the phrases are in. The English is the
 * key, so the screens stay readable, messages from the server need no codes,
 * and a phrase nobody has translated yet is still said, in English.
 */
export const sayIn = (phrases: Phrases): Say => (english, values = {}) => fill(phrases[english] ?? english, values);

export const IN_ENGLISH = sayIn({});
