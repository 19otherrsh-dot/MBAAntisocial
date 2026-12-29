/** On this machine, or beside it in Docker: a name with no dot in it is not on the internet. */
export function isLocalDatabase(uri: string): boolean {
  if (!uri.startsWith('mongodb://')) return false;
  const hosts = uri.slice('mongodb://'.length).split(/[/?]/)[0].split('@').pop()!.split(',');
  return hosts.every((host) => /^(127\.0\.0\.1|\[::1\]|[a-z0-9_-]+)(:\d+)?$/i.test(host));
}

/**
 * The password for invented accounts. The usual one is in the code, where anyone
 * can read it, so it is only good enough for a database nobody else can reach.
 */
export function demoPassword(variable: 'SEED_PASSWORD' | 'LOAD_PASSWORD' | 'DEMO_PASSWORD', usual: string, uri = process.env.MONGODB_URI ?? ''): string {
  const own = process.env[variable];
  if (own) {
    if (own.length < 12) throw new Error(`${variable} needs at least 12 characters.`);
    return own;
  }
  if (!isLocalDatabase(uri)) throw new Error(`This database is not on your computer, and the usual demo password is public. Set ${variable} to one of your own first.`);
  return usual;
}
