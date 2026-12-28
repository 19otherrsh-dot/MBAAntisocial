'use client';

import { useState } from 'react';
import { HEX_COLOUR, shadesOf } from '@campus/core/branding/palette';
import Button from '@campus/ui/Button';
import { CollegeLogo } from '@campus/ui/College';
import { Input } from '@campus/ui/Field';
import FilePick from '@campus/ui/FilePick';
import styles from './college.module.css';

export interface Branding {
  logoUrl: string;
  colour: string;
}

interface BrandingFieldsProps {
  college: string;
  value: Branding;
  errors: Partial<Record<keyof Branding, string>>;
  onChange: (value: Branding) => void;
}

/** A logo and one colour, with what it will look like in light and dark. */
export default function BrandingFields({ college, value, errors, onChange }: BrandingFieldsProps) {
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const valid = HEX_COLOUR.test(value.colour);

  const upload = async (file: File | null) => {
    if (!file || uploading) return;
    setUploading(true);
    setProblem(null);
    try {
      const form = new FormData();
      form.append('folder', 'logos');
      form.append('file', file);
      const response = await fetch('/api/upload', { method: 'POST', body: form });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error?.message ?? 'Could not upload that picture.');
      onChange({ ...value, logoUrl: body.url });
    } catch (caught) {
      setProblem((caught as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <fieldset className={styles.group}>
      <legend>Look</legend>
      <FilePick
        label="Upload a logo"
        prompt={uploading ? 'Uploading…' : value.logoUrl ? 'Choose another logo' : 'Choose a logo'}
        hint="PNG, JPEG or WebP. One that is wider than it is tall fits best."
        accept="image/png,image/jpeg,image/webp"
        file={null}
        onPick={(file) => void upload(file)}
        error={problem ?? undefined}
      />
      <div className={styles.link}>
        <Input
          label="Or a link to it"
          hint="It starts with https://"
          placeholder="https://"
          value={value.logoUrl}
          onChange={(event) => onChange({ ...value, logoUrl: event.target.value })}
          error={errors.logoUrl}
          optional
        />
        <CollegeLogo key={value.logoUrl} src={value.logoUrl} name={college} />
      </div>
      <div className={styles.colourRow}>
        <Input
          label="Colour"
          placeholder="#7a1f3d"
          value={value.colour}
          onChange={(event) => onChange({ ...value, colour: event.target.value })}
          error={errors.colour}
          optional
        />
        <input
          type="color"
          className={styles.swatch}
          aria-label="Pick a colour"
          value={valid ? value.colour : '#5b47f5'}
          onChange={(event) => onChange({ ...value, colour: event.target.value })}
        />
        {value.colour && (
          <Button variant="ghost" onClick={() => onChange({ ...value, colour: '' })}>
            Use the default
          </Button>
        )}
      </div>
      {valid && <Preview colour={value.colour} />}
    </fieldset>
  );
}

function Preview({ colour }: { colour: string }) {
  const { light, dark } = shadesOf(colour);
  return (
    <div>
      <div className={styles.previews}>
        {([['Light', light, '#ffffff'], ['Dark', dark, '#211f28']] as const).map(([label, shades, surface]) => (
          <div key={label} className={styles.preview} style={{ background: surface, color: shades.accentText }}>
            {label}
            <span className={styles.previewButton} style={{ background: shades.accent, color: shades.onAccent }}>
              Button
            </span>
          </div>
        ))}
      </div>
      <p className="dim" style={{ fontSize: 'var(--t-xs)', marginTop: 'var(--s-2)' }}>
        The shade is adjusted where needed so text stays readable.
      </p>
    </div>
  );
}
