/** A whole page that says one thing: not found, something broke, nothing here for you. */
export default function Notice({ logo, title, body, code, children }: {
  logo: React.ReactNode;
  title: string;
  body: string;
  /** A reference to quote when asking for help. */
  code?: string;
  children?: React.ReactNode;
}) {
  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--s-4)',
        padding: 'var(--s-5)',
        textAlign: 'center',
      }}
    >
      {logo}
      <h1 style={{ fontSize: 'var(--t-2xl)' }}>{title}</h1>
      <p className="muted" style={{ maxWidth: '46ch', lineHeight: 1.6 }}>
        {body}
      </p>
      {code && (
        <code className="dim" style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--t-xs)' }}>
          {code}
        </code>
      )}
      <div className="row gap-3 wrap" style={{ justifyContent: 'center' }}>
        {children}
      </div>
    </main>
  );
}
