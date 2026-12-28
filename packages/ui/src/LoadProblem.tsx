'use client';

import Button from './Button';
import { Banner } from './Display';
import { askMissedAgain, someMissed } from './client/answers';
import { useSay } from './Words';

/**
 * What a page says when what it needed did not come. Where asking again could
 * help, that happens by itself after a while, and a button does it now.
 */
export default function LoadProblem({ error }: { error: string | null }) {
  const say = useSay();
  if (!error) return null;
  return (
    <Banner variant="danger" className="load-problem" action={someMissed() && <Button size="sm" variant="secondary" onClick={askMissedAgain}>{say('Try again')}</Button>}>{say(error)}</Banner>
  );
}
