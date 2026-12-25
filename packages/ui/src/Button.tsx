'use client';

import { forwardRef } from 'react';
import { cn } from '@campus/core/utils';
import { buttonClass, type ButtonLook } from './buttonLook';
import styles from './ui.module.css';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, ButtonLook {
  loading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    children,
    variant,
    size,
    fullWidth,
    loading = false,
    icon,
    iconAfter,
    className,
    disabled,
    type = 'button',
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass({ variant, size, fullWidth }, !children, className)}
      disabled={disabled || loading}
      // Announces the pending state rather than only showing a spinner.
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className={styles.spinner} aria-hidden /> : icon}
      {children && <span className={cn(loading && styles.loadingLabel)}>{children}</span>}
      {!loading && iconAfter}
    </button>
  );
});

export default Button;
