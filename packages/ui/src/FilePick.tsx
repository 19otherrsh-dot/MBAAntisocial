'use client';

import { useId, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import { cn, formatFileSize } from '@campus/core/utils';
import styles from './ui.module.css';

interface FilePickProps {
  /** What a screen reader calls it. */
  label: string;
  /** "Choose a PDF" */
  prompt: string;
  hint: string;
  accept: string;
  file: File | null;
  onPick: (file: File | null) => void;
  error?: string;
}

/** One file: press to choose it, or drop it here. */
export default function FilePick({ label, prompt, hint, accept, file, onPick, error }: FilePickProps) {
  const id = useId();
  const [over, setOver] = useState(false);
  const enter = (event: React.DragEvent) => { event.preventDefault(); setOver(true); };
  return (
    <div className={styles.field}>
      <label
        className={cn(styles.filePick, over && styles.filePickOver)}
        onDragEnter={enter} onDragOver={enter} onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); onPick(event.dataTransfer.files[0] ?? null); }}
      >
        <input type="file" className="sr-only" aria-label={label} aria-describedby={id} aria-invalid={Boolean(error)} accept={accept} onChange={(event) => onPick(event.target.files?.[0] ?? null)} />
        {file ? <FileText size={20} aria-hidden /> : <Upload size={20} aria-hidden />}
        <span className={styles.filePickText}>
          <strong>{file ? file.name : prompt}</strong>
          <span>{file ? `${formatFileSize(file.size)}. Press to choose another.` : 'Or drop it here.'}</span>
        </span>
      </label>
      <span id={id} className={error ? styles.error : styles.hint}>{error ?? hint}</span>
    </div>
  );
}
