'use client';

import { useToast } from '../Toast';
import { useSay } from '../Words';
import { errorMessage } from './api';
import { useAction } from './hooks';

/**
 * `useAction` for a button on its own, with no form around it to say what went
 * wrong in. A failure is said in a toast, since a button that quietly does
 * nothing gets pressed again.
 */
export function useButtonAction<TArgs extends unknown[], TResult>(action: (...args: TArgs) => Promise<TResult>) {
  const toast = useToast();
  const say = useSay();
  return useAction(async (...args: TArgs) => {
    try {
      return await action(...args);
    } catch (caught) {
      toast.error(say('Something went wrong.'), errorMessage(caught));
      throw caught;
    }
  });
}
