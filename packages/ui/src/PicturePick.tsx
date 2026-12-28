'use client';

import { useRef } from 'react';
import { Camera } from 'lucide-react';
import Button from './Button';
import { Avatar } from './Display';
import { useToast } from './Toast';
import { api } from './client/api';
import { squarePicture } from './client/picture';
import { sendFile } from './client/upload';
import { useButtonAction } from './client/useButtonAction';

/** Someone's own picture, with the ways to change it. Works in any app with the upload and picture routes. */
export default function PicturePick({ name, image, seed, onChange, stacked }: { name: string; image: string; seed: string; onChange: (image: string) => void; /** The buttons under the picture rather than beside it. */ stacked?: boolean }) {
  const toast = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const change = useButtonAction(async (file: File) => {
    const upload = await sendFile('avatar', await squarePicture(file));
    onChange((await api.put<{ image: string }>('/api/me/picture', { upload })).image);
    toast.success('That is you now');
  });
  const remove = useButtonAction(async () => {
    await api.delete('/api/me/picture');
    onChange('');
  });
  return (
    <div className={stacked ? 'stack gap-2' : 'row gap-3 wrap'} style={stacked ? { alignItems: 'center' } : undefined}>
      <Avatar name={name} image={image} seed={seed} size={64} />
      <div className={stacked ? 'stack gap-1' : 'row gap-1 wrap'}>
        <input ref={picker} type="file" accept="image/*" hidden aria-label="Your picture" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void change.run(file); }} />
        <Button size="sm" variant="secondary" icon={<Camera size={15} />} loading={change.pending} onClick={() => picker.current?.click()}>{image ? 'Change picture' : 'Add a picture'}</Button>
        {image && <Button size="sm" variant="ghost" loading={remove.pending} onClick={() => remove.run()}>Remove</Button>}
      </div>
    </div>
  );
}
