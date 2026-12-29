import type { RightShare } from '@campus/core/lessons/figures';

export const sayShare = (share: RightShare): string => (share === null ? 'Too few yet' : share === 'nearly_all' ? 'Nearly all' : share === 'nearly_none' ? 'Hardly any' : `${share}%`);
