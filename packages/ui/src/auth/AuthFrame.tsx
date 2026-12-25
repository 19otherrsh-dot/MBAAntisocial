import BrandStyle from '../BrandStyle';
import { CollegeLogo } from '../College';
import styles from './auth.module.css';

interface AuthFrameProps {
  /** The app's own name, linked home. */
  logo: React.ReactNode;
  /** The college whose web address this is, when it has one. */
  brand: { name: string; logoUrl: string; css: string } | null;
  aside: { title: string; points: Array<{ icon: React.ReactNode; title: string; body: string }> };
  /** A choice of language, where there is one. */
  picker?: React.ReactNode;
  children: React.ReactNode;
}

/** The page around every signed-out form: the form on one side, what the app is for on the other. */
export default function AuthFrame({ logo, brand, aside, picker, children }: AuthFrameProps) {
  return (
    <div className={styles.page}>
      <BrandStyle css={brand?.css} />
      <main className={styles.formSide}>
        <div className={styles.formHeader}>
          {logo}
          {brand && (
            <span className={styles.collegeName}>
              <CollegeLogo src={brand.logoUrl} name={brand.name} />
              {brand.name}
            </span>
          )}
          {picker}
        </div>
        {children}
      </main>

      <aside className={styles.aside}>
        <h2 className={styles.asideTitle}>{aside.title}</h2>
        <div className={styles.proofList}>
          {aside.points.map((point) => (
            <div key={point.title} className={styles.proof}>
              <span className={styles.proofIcon}>{point.icon}</span>
              <div>
                <div className={styles.proofTitle}>{point.title}</div>
                <p className={styles.proofBody}>{point.body}</p>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
