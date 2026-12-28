/** The picture beside someone's name. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import type { FileRef, FileStore } from '@campus/core/uploads/store';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Upload: (await import('@campus/core/models/Upload')).default,
  picture: await import('@campus/core/account/picture'),
  uploads: await import('@campus/core/uploads/service'),
  store: await import('@campus/core/uploads/store'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('picture', async () => { lib = await load(); });

it('a new picture takes the place of the old one, which is deleted, and nobody can use someone else’s', async () => {
  const removed: string[] = [];
  const store: FileStore = {
    permit: () => ({ url: 'https://files.example', fields: {} }),
    inspect: async () => ({ bytes: 40_000, format: 'jpg', width: 512, height: 512 }),
    remove: async ({ key }: FileRef) => { removed.push(key); },
    link: ({ key }, width) => `https://files.example/${width}/${key}`,
  };
  lib.store.useFileStore(store);
  try {
    const campus = 'Picture College';
    const [mine, theirs] = await Promise.all(['one', 'two'].map(async (name) => {
      const user = await lib.User.create({ name, email: `${name}@picture.edu`, campus, batch: '2026-28', portal: 'management', year: 1, role: 'student' });
      return { id: String(user._id), campus };
    }));
    const send = async (by: typeof mine, kind: 'avatar' | 'document' = 'avatar') => {
      const { id } = await lib.uploads.beginUpload(by, { kind, name: kind === 'avatar' ? 'picture.jpg' : 'notes.pdf', bytes: 40_000 });
      await lib.uploads.finishUpload(by, id);
      return id;
    };
    const imageOf = async ({ id }: typeof mine) => (await lib.User.findById(id).select('image').lean())?.image;

    const notes = await send(mine, 'document');
    await lib.uploads.claimUpload(mine, notes, 'document');
    const first = await lib.picture.setPicture(mine, await send(mine));
    assert.match(first, /^https:\/\/files\.example\/256\/avatars\//);
    const second = await lib.picture.setPicture(mine, await send(mine));
    assert.equal(await imageOf(mine), second);
    assert.deepEqual(removed.map((key) => first.endsWith(key)), [true], 'only the old picture, and none of their notes');

    await assert.rejects(lib.picture.setPicture(theirs, await send(mine)), /expired/);
    await assert.rejects(lib.picture.setPicture(mine, await send(mine, 'document')), /expired/);
    assert.equal(await imageOf(theirs), '');

    await lib.picture.removePicture(mine);
    assert.equal(await imageOf(mine), '');
    assert.ok(removed.some((key) => second.endsWith(key)));
    assert.equal(await lib.Upload.countDocuments({ _id: notes }), 1);
  } finally {
    lib.store.useFileStore(undefined);
  }
});
