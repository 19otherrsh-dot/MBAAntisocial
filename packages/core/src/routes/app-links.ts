import { CURRENT_APP } from '../apps';
import { env } from '../env';

/**
 * Proof that the app in a store and this website belong to the same people.
 * Without it a phone shows the browser's address bar inside the app, and links
 * open in the browser. Each says nothing until the app exists.
 */
const missing = () => new Response('Not found', { status: 404 });
const json = (body: unknown) => Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } });

/** Android, at `/.well-known/assetlinks.json`. */
export function androidLinks(): Response {
  const app = env.androidApps[CURRENT_APP];
  if (!app) return missing();
  return json([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: app.id, sha256_cert_fingerprints: app.fingerprints },
  }]);
}

/** iPhone, at `/.well-known/apple-app-site-association`. Links to files and to what other computers call stay out of the app. */
export function appleLinks(): Response {
  const id = env.appleApps[CURRENT_APP];
  if (!id) return missing();
  return json({ applinks: { details: [{ appIDs: [id], components: [{ '/': '/api/*', exclude: true }, { '/': '*' }] }] }, webcredentials: { apps: [id] } });
}
