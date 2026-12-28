'use client';

import { refusal } from '@campus/core/uploads/kinds';

/** Sharp at the size it is shown, and about 40 KB, where a phone's own photo is 5 MB. */
const SIDE = 512;

/** The middle of a photo, square and small. Made in the browser, so that nothing larger is ever sent. */
export async function squarePicture(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bitmap) {
    const no = refusal('avatar', file);
    // Something the browser cannot draw may still be something the file store can open.
    if (no) throw new Error('We could not open that picture. Try a JPEG or PNG.');
    return file;
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.min(side, SIDE), height: Math.min(side, SIDE) });
  const pen = canvas.getContext('2d')!;
  // A see-through picture would come out black.
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
  if (!blob) throw new Error('We could not open that picture. Try a JPEG or PNG.');
  return new File([blob], 'picture.jpg', { type: 'image/jpeg' });
}
