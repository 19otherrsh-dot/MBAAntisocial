'use client';

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@campus/core/utils';
import Button from './Button';
import { useWayOut } from './client/useWayOut';
import { useLanguage, useSay } from './Words';
import styles from './ui.module.css';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Fewer letters than this are quicker to type again than to be asked about. */
const WORTH_KEEPING = 20;
/** Boxes someone writes in, and not those they search or prove themselves with. */
const isWriting = (box: unknown): box is HTMLInputElement | HTMLTextAreaElement =>
  box instanceof HTMLTextAreaElement || (box instanceof HTMLInputElement && ['text', 'email', 'tel', 'url', 'number'].includes(box.type));

/** Long enough for a button that was waiting on the answer to be usable again. */
const BACK_ON_MS = 60;

/**
 * A modal with the accessibility behaviour a modal actually needs: focus moves
 * in on open and returns to the trigger on close, Tab is trapped inside, Escape
 * dismisses, and the page behind it cannot scroll. A way out that is easy to
 * take by accident asks first, once something has been written.
 */
export default function Dialog({ open, ...rest }: DialogProps) {
  return open && typeof document !== 'undefined' ? createPortal(<Panel {...rest} />, document.body) : null;
}

/** Exists only while the dialog is open. */
function Panel({ onClose, title, description, children, footer, wide }: Omit<DialogProps, 'open'>) {
  const say = useSay();
  const language = useLanguage();
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Where to go back to. Noted before anything inside is on the page, since a
  // field with `autoFocus` has already taken the focus by the time effects run.
  const [cameFrom] = useState(() => document.activeElement as HTMLElement | null);

  // What each box held before it was written in.
  const before = useRef(new Map<HTMLInputElement | HTMLTextAreaElement, string>());
  const writingIn = useRef<HTMLElement | null>(null);
  const [asking, setAsking] = useState(false);

  const leave = () => {
    if (asking) return stay();
    const written = [...before.current].reduce((sum, [box, was]) => sum + (box.isConnected && box.value !== was ? box.value.trim().length : 0), 0);
    if (written < WORTH_KEEPING) return onClose();
    writingIn.current = document.activeElement as HTMLElement | null;
    setAsking(true);
  };
  const stay = () => {
    setAsking(false);
    writingIn.current?.focus();
  };
  useWayOut(true, leave);

  useEffect(() => {
    const panel = panelRef.current;
    const note = ({ target }: Event) => { if (isWriting(target) && !before.current.has(target)) before.current.set(target, target.value); };
    panel?.addEventListener('beforeinput', note);
    return () => panel?.removeEventListener('beforeinput', note);
  }, []);

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // One dialog can ask something over another, and the keys belong to the one on top.
    if ([...document.querySelectorAll('[aria-modal="true"]')].at(-1) !== panelRef.current) return;

    if (event.key !== 'Tab' || !panelRef.current) return;

    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
    ).filter((el) => el.offsetParent !== null);
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    // Wrap focus at both ends so Tab cannot escape to the page behind.
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => handleKeyDown(event);
    document.addEventListener('keydown', onKeyDown);

    // Defer so the panel has mounted before focus moves into it.
    const raf = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      (panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel).focus();
    });

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      cameFrom?.focus();
      // The button may be switched off until whatever it started has ended.
      setTimeout(() => { if (document.activeElement === document.body) cameFrom?.focus(); }, BACK_ON_MS);
    };
  }, [cameFrom]);

  return (
    <div
      className={styles.dialogBackdrop}
      onMouseDown={(event) => {
        // Only a press that both starts and ends on the backdrop closes it, so
        // a drag that ends outside the panel does not dismiss the form.
        if (event.target === event.currentTarget) leave();
      }}
    >
      <div
        ref={panelRef}
        className={cn(styles.dialog, wide && styles.dialogWide)}
        role="dialog"
        aria-modal="true"
        lang={language}
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        tabIndex={-1}
      >
        <div className={styles.dialogHeader}>
          <div>
            <h2 className={styles.dialogTitle} id={`${id}-title`}>
              {title}
            </h2>
            {description && (
              <p className={styles.dialogDescription} id={`${id}-description`}>
                {description}
              </p>
            )}
          </div>
          <button className={styles.dialogClose} onClick={leave} aria-label={say('Close')}>
            <X size={17} />
          </button>
        </div>

        <div className={styles.dialogBody}>{children}</div>

        {asking ? (
          <div className={styles.dialogFooter} role="alertdialog" aria-labelledby={`${id}-ask`}>
            <p id={`${id}-ask`} className={styles.dialogAsk}>{say('Close this? What you wrote will be lost.')}</p>
            <Button variant="ghost" onClick={onClose}>{say('Close it')}</Button>
            <Button autoFocus onClick={stay}>{say('Keep writing')}</Button>
          </div>
        ) : (
          footer && <div className={styles.dialogFooter}>{footer}</div>
        )}
      </div>
    </div>
  );
}
