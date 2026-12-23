import { HandHeart } from 'lucide-react';
import { helpInWords, type HelpGiven } from '@campus/core/reputation/levels';
import { Chip } from '../Display';

/** Useful help someone has given. Shows nothing for someone who has yet to, who is simply new. */
export default function HelpBadge({ help, words = false }: { help: HelpGiven; words?: boolean }) {
  const text = helpInWords(help);
  if (!help.level && !(words && text)) return null;
  return (
    <span className="row gap-2 wrap">
      {help.level && <Chip tone="teal" icon={<HandHeart size={12} aria-hidden />} title={text}>{help.level.label}</Chip>}
      {words && text && <span className="dim" style={{ fontSize: 'var(--t-xs)' }}>{text}</span>}
    </span>
  );
}
