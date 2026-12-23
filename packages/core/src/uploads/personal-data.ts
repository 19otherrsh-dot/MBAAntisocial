import type { PersonalData } from '../account/personal-data';
import Upload, { type IUpload } from '../models/Upload';
import { removeUploads } from './service';
import { canUpload, fileStore } from './store';

/** Last of the areas to go: whatever used a file has been dealt with by then. */
export const UPLOAD_DATA: PersonalData = {
  async collect({ id }) {
    const files = await Upload.find({ user: id, status: 'ready' }).lean<IUpload[]>();
    return { uploads: files.map(({ kind, name, bytes, key, createdAt }) => ({ kind, name, bytes, createdAt, ...(canUpload() ? { link: fileStore().link({ kind, key }, 2400) } : {}) })) };
  },
  async erase({ id }) {
    await removeUploads({ user: id });
    // Any the file store would not delete lose their owner and are tried again by the daily tidy-up.
    await Upload.updateMany({ user: id }, { $unset: { usedAt: 1 }, $set: { name: '' } });
  },
};
