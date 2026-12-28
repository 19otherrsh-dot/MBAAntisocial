import { MESSAGE_MAX } from '@campus/core/moderation/limits';
import { Textarea } from '../Field';

/** What goes with the notice to whoever wrote something. The moderator writes it for them, so it says what they will not be told. */
export default function MessageToAuthor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Textarea
      label="A word to whoever wrote it"
      hint="They get a notice with the reason, and this. Never who reported it, or who you are."
      value={value}
      onChange={(event) => onChange(event.target.value)}
      maxLength={MESSAGE_MAX}
      rows={2}
      optional
    />
  );
}
