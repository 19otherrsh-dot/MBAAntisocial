import handler from '@campus/core/proxy';

// Declared here because Next.js looks for the function in this file.
export default handler;

export const config = {
  matcher: [
    /*
     * Page routes only. `/api/*` is excluded on purpose: this layer answers an
     * unauthenticated request with a redirect to /login, which a `fetch` client
     * cannot act on. API routes are guarded by the `route()` wrapper instead,
     * which returns a real 401 JSON body.
     *
     * The service worker, manifest, and icons are excluded too: a browser
     * fetches them without a session, and answering with a login redirect
     * makes the app uninstallable and the worker fail to register.
     */
    '/((?!api/|\\.well-known/|_next/static|_next/image|favicon.ico|icon.svg|icon-(?:maskable-)?\\d+x\\d+\\.png|apple-icon.png|manifest.webmanifest|sw.js|robots.txt|sitemap.xml).*)',
  ],
};
