import { giveBackUsage, takeUsage } from '@campus/core/plans/usage';
import { route, created } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { uploadToCloudinary } from '@campus/core/cloudinary';
import { MAX_DIRECT_UPLOAD_BYTES } from '@campus/core/constants';

/**
 * Small images: profile pictures and college logos. Study files go straight
 * from the browser to the file store instead, through /api/uploads.
 *
 * Everything below is enforced server-side. The client picker restricts what a
 * user can conveniently choose; it does not restrict what can be posted to this
 * endpoint, and this is the only place the distinction matters.
 */

/**
 * Destinations, chosen by key rather than by path.
 *
 * The folder was previously taken straight from the form body, which let a
 * caller write anywhere in the account's namespace — including over another
 * feature's assets.
 */
const FOLDERS = {
  avatars: 'mba_antisocial/avatars',
  logos: 'mba_antisocial/logos',
} as const;

type FolderKey = keyof typeof FOLDERS;

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const POST = route({ rateLimit: 'upload' }, async ({ request, actor }) => {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_SECRET) {
    throw new ApiError(503, 'uploads_unavailable', 'File uploads are not set up here.');
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw ApiError.badRequest('Could not read that upload.');
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    throw ApiError.badRequest('No file provided.');
  }

  const folderKey = String(formData.get('folder') ?? '') as FolderKey;
  if (!(folderKey in FOLDERS)) {
    throw ApiError.badRequest('Unknown upload destination.');
  }

  if (folderKey === 'logos' && !actor.isAdmin && !actor.isOperator) {
    throw ApiError.forbidden('Only an admin can upload a college logo.');
  }

  /*
   * Size is checked before the body is read into memory. The upload is
   * base64-encoded for Cloudinary, which costs roughly a third again on top of
   * the raw bytes, so an unbounded file here is an out-of-memory vector rather
   * than merely a large upload.
   */
  if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
    throw ApiError.unprocessable(
      `Uploads are limited to ${Math.round(MAX_DIRECT_UPLOAD_BYTES / 1_048_576)} MB.`
    );
  }
  if (file.size === 0) {
    throw ApiError.badRequest('That file is empty.');
  }

  const mime = file.type || 'application/octet-stream';
  if (!ALLOWED_MIME.has(mime)) {
    throw ApiError.unprocessable('Use a PNG, JPEG or WebP image.');
  }

  // Reserved first and handed back on failure, so parallel uploads cannot overshoot.
  const megabytes = file.size / 1_048_576;
  if (!(await takeUsage(actor.campus, 'storageMb', megabytes))) {
    throw new ApiError(403, 'storage_full', 'Your college has used all its file storage. Ask an admin.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const base64Str = `data:${mime};base64,${Buffer.from(arrayBuffer).toString('base64')}`;

  const result = await uploadToCloudinary(base64Str, FOLDERS[folderKey]).catch(async (error: unknown) => {
    await giveBackUsage(actor.campus, 'storageMb', megabytes);
    throw error;
  });

  // Logged with the uploader so an abusive asset can be traced back. The
  // uploader is not in the public response, only the server's own record.
  console.info(`[upload] ${actor.id} -> ${result.public_id} (${result.bytes} bytes, ${mime})`);

  return created({
    url: result.url,
    publicId: result.public_id,
    format: result.format,
    bytes: result.bytes,
    originalFilename: file.name,
  });
});
