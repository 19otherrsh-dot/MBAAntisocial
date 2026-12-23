import { createHash } from 'node:crypto';
import { ApiError } from '../api/errors';
import cloudinary from '../cloudinary';
import { env } from '../env';
import { UPLOAD_KINDS, type UploadKind } from './kinds';

/** Where files are kept. Cloudinary is the one there is. */
export interface FileRef {
  kind: UploadKind;
  key: string;
}
export interface FileStore {
  /** Everything a browser needs to send one file to one place, once. */
  permit(file: FileRef): { url: string; fields: Record<string, string> };
  /** What actually arrived. Null when nothing did. */
  inspect(file: FileRef): Promise<{ bytes: number; format: string; width: number; height: number } | null>;
  remove(file: FileRef): Promise<void>;
  /** An address to show it from. `width` in pixels, for images. */
  link(file: FileRef, width?: number): string;
}

/** Larger than any screen here shows, and a tenth of the size a phone takes. */
const KEEP = 'c_limit,h_2400,w_2400';

export class CloudinaryStore implements FileStore {
  /** `api` is only ever changed by tests. */
  constructor(private readonly keys: { cloud: string; key: string; secret: string }, private readonly api = 'https://api.cloudinary.com') {}

  private options({ kind }: FileRef) {
    const { store, isPrivate } = UPLOAD_KINDS[kind];
    return { resource_type: store, type: isPrivate ? 'authenticated' : 'upload' };
  }

  permit(file: FileRef) {
    const { store, formats } = UPLOAD_KINDS[file.kind];
    // Every one of these is covered by the signature, so none can be changed on the way.
    const signed = {
      public_id: file.key, overwrite: 'false', timestamp: String(Math.floor(Date.now() / 1000)), type: this.options(file).type,
      ...(store === 'image' ? { allowed_formats: formats.join(','), transformation: KEEP } : {}),
    };
    const signature = cloudinary.utils.api_sign_request(signed, this.keys.secret);
    // Always the real address: the page's security policy names it.
    return { url: `https://api.cloudinary.com/v1_1/${this.keys.cloud}/${store}/upload`, fields: { ...signed, api_key: this.keys.key, signature } };
  }

  private async admin(method: 'GET' | 'DELETE', path: string): Promise<Response> {
    return fetch(`${this.api}/v1_1/${this.keys.cloud}/resources/${path}`, {
      method, cache: 'no-store', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Basic ${Buffer.from(`${this.keys.key}:${this.keys.secret}`).toString('base64')}` },
    });
  }

  async inspect(file: FileRef) {
    const { resource_type, type } = this.options(file);
    const response = await this.admin('GET', `${resource_type}/${type}/${file.key.split('/').map(encodeURIComponent).join('/')}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`The file store answered ${response.status}.`);
    const { bytes, format, width, height } = (await response.json()) as { bytes: number; format?: string; width?: number; height?: number };
    return { bytes, format: format ?? '', width: width ?? 0, height: height ?? 0 };
  }

  async remove(file: FileRef) {
    const { resource_type, type } = this.options(file);
    const response = await this.admin('DELETE', `${resource_type}/${type}?${new URLSearchParams({ 'public_ids[]': file.key, invalidate: 'true' })}`);
    if (!response.ok && response.status !== 404) throw new Error(`The file store answered ${response.status}.`);
  }

  link(file: FileRef, width?: number) {
    const { store, isPrivate } = UPLOAD_KINDS[file.kind];
    return cloudinary.url(file.key, {
      ...this.options(file), cloud_name: this.keys.cloud, api_secret: this.keys.secret, secure: true, sign_url: isPrivate,
      // Made afresh for showing, which also leaves behind where and when the photo was taken.
      ...(store === 'image' ? { transformation: [{ crop: 'limit', width: width ?? 1600, quality: 'auto', fetch_format: 'auto' }] } : {}),
    });
  }
}

let store: FileStore | null | undefined;
/** For tests. */
export function useFileStore(next: FileStore | null | undefined): void {
  store = next;
}

function configured(): FileStore | null {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  return cloud && key && secret ? new CloudinaryStore({ cloud, key, secret }, env.FILE_STORE_STAND_IN) : null;
}

export const canUpload = (): boolean => (store === undefined ? configured() : store) !== null;
export function fileStore(): FileStore {
  const found = store === undefined ? (store = configured()) : store;
  if (!found) throw new ApiError(503, 'uploads_unavailable', 'File uploads are not set up here.');
  return found;
}

/** An unguessable place for a file, in its kind's folder. */
export function placeFor(kind: UploadKind, id: string, ending: string): string {
  const { folder, store: where } = UPLOAD_KINDS[kind];
  const name = `${id}-${createHash('sha256').update(crypto.randomUUID()).digest('hex').slice(0, 16)}`;
  // Files kept as they are keep their ending, or nothing knows how to open them.
  return `${folder}/${name}${where === 'raw' ? `.${ending}` : ''}`;
}
