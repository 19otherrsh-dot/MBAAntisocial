import styles from '@/app/(app)/app.module.css';

export default function Head({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className={styles.head}>
      <div>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
      {children && <div className="row gap-2 wrap">{children}</div>}
    </div>
  );
}
