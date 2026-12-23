const base = Number(process.env.E2E_BOTH_PORT ?? 3200);
const at = (offset: number) => `http://localhost:${base + offset}`;

export const STUDENT = at(0);
export const ALUMNI = at(1);
export const CALENDARS = at(2);
export const authFile = (name: string) => `${__dirname}/.auth/${base}/${name}.json`;
