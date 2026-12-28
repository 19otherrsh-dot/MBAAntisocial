/** What can be sent straight to the file store, and the rules for each. Used by the browser too, to say no before anything is sent. */
interface KindRule {
  folder: string;
  maxBytes: number;
  /** Accepted file name endings, and what the file store is told to accept. */
  formats: readonly string[];
  /** `image` is opened, checked and resized on arrival. `raw` is kept as it is. */
  store: 'image' | 'raw';
  /** Private files open only through a link we sign. */
  isPrivate: boolean;
}
const MB = 1_048_576;

export const UPLOAD_KINDS = {
  /** Made small and square by the browser before it is sent: see `squarePicture`. */
  avatar: { folder: 'avatars', maxBytes: 4 * MB, formats: ['jpg', 'jpeg', 'png', 'webp'], store: 'image', isPrivate: false },
  photo: { folder: 'event-photos', maxBytes: 15 * MB, formats: ['jpg', 'jpeg', 'png', 'webp', 'heic'], store: 'image', isPrivate: true },
  document: { folder: 'mba_antisocial/resources', maxBytes: 25 * MB, formats: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xlsx', 'md', 'txt'], store: 'raw', isPrivate: false },
} as const satisfies Record<string, KindRule>;
export type UploadKind = keyof typeof UPLOAD_KINDS;

export const endingOf = (name: string): string => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? '';

/** Why a file cannot be sent, or null when it can. */
export function refusal(kind: UploadKind, file: { name: string; size: number }): string | null {
  const { formats, maxBytes }: KindRule = UPLOAD_KINDS[kind];
  if (!formats.includes(endingOf(file.name))) return `Use one of these: ${formats.join(', ')}.`;
  if (file.size === 0) return 'That file is empty.';
  return file.size > maxBytes ? `That file is over ${Math.round(maxBytes / MB)} MB.` : null;
}
