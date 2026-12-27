'use client';

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@campus/core/utils';
import styles from './ui.module.css';

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  /** For what cannot be taken back. */
  danger?: boolean;
  onSelect: () => void;
}

const GAP = 4;

/**
 * The things someone can do to a card but seldom does, behind three dots.
 * A native popover: it lies over everything whatever the card clips or stacks,
 * and Escape or a press anywhere else closes it.
 */
export default function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  /** Where the button was when the menu was placed against it. */
  const anchored = useRef(0);
  const onMove = useEffectEvent(() => {
    // The tail of a scroll that ended before the menu opened moves nothing.
    if (Math.abs((trigger.current?.getBoundingClientRect().top ?? 0) - anchored.current) > 1) list.current?.hidePopover();
  });
  useEffect(() => {
    if (!open) return;
    const listen = () => onMove();
    window.addEventListener('scroll', listen, { capture: true, passive: true });
    window.addEventListener('resize', listen);
    return () => {
      window.removeEventListener('scroll', listen, { capture: true });
      window.removeEventListener('resize', listen);
    };
  }, [open]);

  if (items.length === 0) return null;

  const place = () => {
    const button = trigger.current?.getBoundingClientRect();
    const panel = list.current;
    if (!button || !panel) return;
    anchored.current = button.top;
    const height = panel.offsetHeight;
    const below = button.bottom + GAP;
    panel.style.top = `${below + height > window.innerHeight ? button.top - GAP - height : below}px`;
    panel.style.right = `${document.documentElement.clientWidth - button.right}px`;
  };

  const choices = () => Array.from(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const onKeyDown = (event: React.KeyboardEvent) => {
    const all = choices();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    } else if (event.key === 'Tab') list.current?.hidePopover();
  };

  return (
    <>
      <button ref={trigger} type="button" className={styles.menuButton} popoverTarget={id} aria-haspopup="menu" aria-expanded={open} aria-label={label}>
        <MoreHorizontal size={17} aria-hidden />
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className={styles.menu}
        onKeyDown={onKeyDown}
        onToggle={(event) => {
          const now = event.newState === 'open';
          setOpen(now);
          if (!now) return;
          place();
          choices()[0]?.focus({ preventScroll: true });
        }}
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={cn(styles.menuItem, item.danger && styles.menuDanger)}
            onClick={() => {
              list.current?.hidePopover();
              item.onSelect();
            }}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
