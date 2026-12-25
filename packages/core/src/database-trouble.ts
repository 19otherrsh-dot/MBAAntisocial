/** Why the database could not be reached, for the person setting the site up. Says what to do and never repeats the address, which holds the password. */
const CAUSES: ReadonlyArray<{ looks: RegExp; what: string }> = [
  { looks: /bad auth|authentication failed|auth error/i, what: 'The password or user name in MONGODB_URI is wrong. In Atlas, open Database Access, set a new password, and put it in the address.' },
  { looks: /querySrv|ENOTFOUND|EAI_AGAIN|Invalid (scheme|connection string)|URI (malformed|contained)|unescaped/i, what: 'The address in MONGODB_URI is not right. Copy it again from Atlas, under Connect, Drivers.' },
  { looks: /[^]*/, what: 'The database is not letting this site in. In Atlas, open Network Access and add 0.0.0.0/0. Your own computer being on the list is not enough.' },
];

export const databaseTrouble = (error: unknown): string => {
  const said = `${(error as Error)?.message ?? error} ${String((error as Error)?.cause ?? '')}`;
  return CAUSES.find(({ looks }) => looks.test(said))!.what;
};
