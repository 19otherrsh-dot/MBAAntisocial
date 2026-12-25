import { expect, type APIRequestContext } from '@playwright/test';

/** Whether a phone will offer to install the app: every icon has to be the kind and the size it says it is. */
export async function isInstallable(request: APIRequestContext): Promise<void> {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ id: '/home', start_url: '/home', display: 'standalone' });
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons as Array<{ src: string; sizes: string }>) {
    const file = await (await request.get(icon.src)).body();
    expect(file.subarray(1, 4).toString('latin1'), icon.src).toBe('PNG');
    // Width and height, from where every PNG keeps them.
    expect(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, icon.src).toBe(icon.sizes);
  }
  for (const { url } of manifest.shortcuts as Array<{ url: string }>) expect((await request.get(url)).ok(), url).toBe(true);
}
