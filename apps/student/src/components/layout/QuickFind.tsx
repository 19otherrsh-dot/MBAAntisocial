'use client';

import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, Building, CornerDownLeft, Library, Search, UserRound } from 'lucide-react';
import { canSee, menuFor, type NavItem } from './navigation';
import { viewerOf } from './viewer';
import { pagesFor, useCampusFinds, type Found } from '@/lib/client/find';
import { useMe } from '@/lib/client/me';
import { usePortal } from '@/lib/client/portal';
import { cn } from '@campus/core/utils';
import styles from './find.module.css';

/** In the menu as a card at the bottom, so it is only listed here. */
const PROFILE: NavItem = { href: '/profile', label: 'Profile and settings', icon: UserRound, hint: 'Your name, notifications, sign-in', also: 'account password theme avatar privacy' };

const ICONS: Record<string, typeof Search> = { Companies: Building, 'Interview questions': BookOpen, Resources: Library };

const neverChanges = () => () => {};
const onMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** Typing in a field is typing, not a shortcut. */
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * The way to anywhere: thirty pages, and what the campus wrote down, from one
 * box. Opened by the button, by Ctrl or Cmd with K, or by a slash.
 */
export default function QuickFind() {
  const [open, setOpen] = useState(false);
  const mac = useSyncExternalStore(neverChanges, onMac, () => false);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const chord = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k';
    const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target);
    // Another dialog has the screen, and this would open underneath or over it.
    if ((!chord && !slash) || (!open && document.querySelector('dialog[open], [aria-modal="true"]'))) return;
    event.preventDefault();
    setOpen(slash || !open);
  });

  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K /">
        <Search size={16} aria-hidden />
        <span className={styles.triggerText}>Search or jump to</span>
        <kbd className={styles.key} aria-hidden>{mac ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      {open && <Palette onClose={() => setOpen(false)} />}
    </>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const portal = usePortal();
  const { me } = useMe();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  const [at, setAt] = useState(0);
  const { groups, looking } = useCampusFinds(typed);

  useEffect(() => dialog.current?.showModal(), []);

  const viewer = viewerOf(me);
  const items = [...menuFor(portal).flatMap((group) => group.items.filter((item) => canSee(item, viewer))), PROFILE];
  const pages = pagesFor(items, typed);
  const sections = [
    { label: 'Pages', found: pages.map(({ href, label, hint, icon }) => ({ id: href, label, hint, href, icon })) },
    ...groups.map(({ label, found }) => ({ label: label === 'Companies' ? portal.words.employers : label, found: found.map((each) => ({ ...each, icon: ICONS[label] })) })),
  ].filter(({ found }) => found.length > 0);
  const all = sections.flatMap(({ found }) => found);
  /** Where each section starts in the one list the arrow keys walk. */
  const starts = sections.map((_, index) => sections.slice(0, index).reduce((sum, { found }) => sum + found.length, 0));
  const current = Math.min(at, all.length - 1);

  const go = (found: Found | undefined) => {
    if (!found) return;
    onClose();
    router.push(found.href);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const to = { ArrowDown: current + 1, ArrowUp: current - 1 }[event.key];
    if (to !== undefined && all.length > 0) {
      event.preventDefault();
      const next = (to + all.length) % all.length;
      setAt(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      go(all[current]);
    }
  };

  return (
    <dialog
      ref={dialog}
      className={styles.panel}
      aria-label="Search or jump to"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={styles.field}>
        <Search size={18} aria-hidden />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded={all.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={all.length > 0 ? `${id}-${current}` : undefined}
          aria-autocomplete="list"
          aria-label="Search or jump to"
          placeholder={`A page, ${portal.words.anEmployer}, a question, some notes`}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={80}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setAt(0);
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" className={styles.close} onClick={onClose}>Close</button>
      </div>

      <div className={styles.results} id={`${id}-list`} role="listbox" aria-label="Results">
        {sections.map(({ label, found }, section) => (
          <div key={label} role="group" aria-label={label}>
            <div className={styles.heading} aria-hidden>{label}</div>
            {found.map((each, offset) => {
              const mine = starts[section] + offset;
              const Icon = each.icon;
              return (
                <div
                  key={each.id}
                  id={`${id}-${mine}`}
                  role="option"
                  aria-selected={mine === current}
                  className={cn(styles.result, mine === current && styles.resultActive)}
                  onMouseMove={() => mine !== current && setAt(mine)}
                  onClick={() => go(each)}
                >
                  <Icon size={17} aria-hidden />
                  <span className={styles.label}>{each.label}</span>
                  {each.hint && <span className={styles.hint}>{each.hint}</span>}
                  {mine === current ? <CornerDownLeft size={14} aria-hidden /> : <ArrowRight size={14} className={styles.go} aria-hidden />}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <p className={styles.nothing} role="status">
        {all.length === 0 && (looking ? 'Looking…' : `Nothing called “${typed.trim()}” on your campus yet.`)}
      </p>
    </dialog>
  );
}
