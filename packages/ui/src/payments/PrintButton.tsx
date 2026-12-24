'use client';

import styles from './invoice.module.css';

export default function PrintButton() {
  return <button type="button" className={styles.print} onClick={() => window.print()}>Print or save as PDF</button>;
}
