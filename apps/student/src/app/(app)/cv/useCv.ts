'use client';

import type { CvContent, CvVersionInput } from '@campus/core/cv/content';
import type { CvFormat } from '@campus/core/cv/format';
import { useApiQuery } from '@campus/ui/client/hooks';

/** As it arrives: dates are text. */
export interface CvVersion extends CvVersionInput {
  _id: string;
  updatedAt: string;
}
export interface CvData {
  content: CvContent;
  revision: number;
  versions: CvVersion[];
  format: CvFormat;
  canSetFormat: boolean;
}
export const useCv = () => useApiQuery<CvData>('/api/cv');

/** An id for a new entry or point. Only ever compared with others in the same CV. */
export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, '0')).join('');
