import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type Method = (typeof METHODS)[number];
export interface ApiRoute {
  /** As in the folder names: `/api/office/records/[id]`. */
  route: string;
  method: Method;
  /** With an id in each gap that belongs to nothing. */
  url: string;
  /** Whether the file itself names a role it is for. */
  guarded: boolean;
}

const NOTHING = 'a'.repeat(24);

/** Every address an app answers, read from its folders, so a new one is tested without anyone remembering to add it. */
export function apiRoutes(appDir: string): ApiRoute[] {
  const root = path.join(appDir, 'src/app');
  const files = readdirSync(path.join(root, 'api'), { recursive: true, encoding: 'utf8' }).filter((file) => path.basename(file) === 'route.ts');
  return files.sort().flatMap((file) => {
    const route = `/api/${path.dirname(file).split(path.sep).join('/')}`;
    const source = readFileSync(path.join(root, 'api', file), 'utf8');
    const methods = METHODS.filter((method) => new RegExp(`export (const|async function|function) ${method}\\b|\\bas ${method}\\b|(?:export|const) \\{[^}]*\\b${method}\\b`).test(source));
    if (methods.length === 0) throw new Error(`${route} exports no method this can see.`);
    return methods.map((method) => ({ route, method, url: route.replace(/\[[^\]]+\]/g, NOTHING), guarded: /\brequire(Operator|Admin|AlumniOffice|Staff|Moderator)\b/.test(source) }));
  });
}
