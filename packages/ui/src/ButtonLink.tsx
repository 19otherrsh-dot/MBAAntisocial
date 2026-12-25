import Link from 'next/link';
import Button from './Button';
import { buttonClass, type ButtonLook } from './buttonLook';

interface ButtonLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>, ButtonLook {
  href: string;
  /** For a file, or a page outside the app: loaded by the browser in the ordinary way. */
  plain?: boolean;
  /** Nowhere to go yet. Shown as a button that cannot be pressed, since a link cannot be switched off. */
  disabled?: boolean;
}

/**
 * Goes somewhere, and looks like a button. One thing to the keyboard and to a
 * screen reader: a button inside a link is two, and says so twice.
 */
export default function ButtonLink({ href, plain, disabled, variant, size, fullWidth, icon, iconAfter, className, children, ...rest }: ButtonLinkProps) {
  if (disabled) return <Button disabled {...{ variant, size, fullWidth, icon, iconAfter, className }}>{children}</Button>;
  const props = { ...rest, href, className: buttonClass({ variant, size, fullWidth }, !children, className) };
  const inside = <>{icon}{children && <span>{children}</span>}{iconAfter}</>;
  return plain ? <a {...props}>{inside}</a> : <Link {...props}>{inside}</Link>;
}
