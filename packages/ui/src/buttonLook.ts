import { cn } from '@campus/core/utils';
import styles from './ui.module.css';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'soft'
  | 'danger'
  | 'dangerGhost';

/** What a button looks like, whatever it does. */
export interface ButtonLook {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  icon?: React.ReactNode;
  iconAfter?: React.ReactNode;
}
export const buttonClass = ({ variant = 'primary', size = 'md', fullWidth }: ButtonLook, iconOnly: boolean, className?: string): string =>
  cn(styles.button, styles[variant], styles[size], iconOnly && styles.iconOnly, fullWidth && styles.fullWidth, className);
