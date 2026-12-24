import React, { useState } from 'react';
import { Input } from 'antd';

interface WorkflowNotesInputProps {
  saved: string;
  disabled: boolean;
  /** Resolves to true once the notes are stored. */
  onSave: (notes: string) => Promise<boolean>;
}

/** Notes box that saves on leaving it. It holds its own text only while there is an unsaved edit. */
export const WorkflowNotesInput: React.FC<WorkflowNotesInputProps> = ({ saved, disabled, onSave }) => {
  const [draft, setDraft] = useState<string | null>(null);

  const handleBlur = async () => {
    if (draft === null) return;
    // Keep the typed text on screen when saving fails.
    if (draft === saved || await onSave(draft)) setDraft(null);
  };

  return (
    <Input
      size="small"
      value={draft ?? saved}
      placeholder="Notes"
      disabled={disabled}
      onChange={event => setDraft(event.target.value)}
      onBlur={handleBlur}
    />
  );
};
