import { TextField } from '@packages/ui/TextField';

import { REPORT_NOTE_MAX } from '@/services';

import { styles } from './styles';

export const REPORT_NOTE_LABEL = 'Add a note for the investigation (optional)';

/** "12/500 characters" (the trimmed length is what is sent). */
export function noteCounterText(note: string): string {
  return `${note.length}/${REPORT_NOTE_MAX} characters`;
}

export type ReportNoteProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** While the report is being sent. */
  disabled?: boolean;
};

/**
 * The optional note sent with a report (inspector-reports-log D8, AC19): plain text, at most 500
 * characters, with a counter. Shown only on a reportable, unrecorded result. Kept in memory only.
 */
export function ReportNote({ value, onChangeText, disabled = false }: ReportNoteProps) {
  return (
    <TextField
      label={REPORT_NOTE_LABEL}
      value={value}
      onChangeText={onChangeText}
      maxLength={REPORT_NOTE_MAX}
      multiline
      textAlignVertical="top"
      editable={!disabled}
      helperText={noteCounterText(value)}
      autoCapitalize="sentences"
      style={styles.root}
      testID="report-note"
    />
  );
}
