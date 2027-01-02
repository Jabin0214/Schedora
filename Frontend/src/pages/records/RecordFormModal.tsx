import React from 'react';
import { propertyHub } from '../../api/propertyHub';
import type { HubRecord, HubRecordInput, RecordLink } from '../../types/propertyHub';
import { HubFormModal } from '../properties/HubFormModal';
import { RECORD_FIELDS } from '../properties/hubFields';

interface RecordFormModalProps {
  /** null adds a new one. */
  record: HubRecord | null;
  /** What a new one belongs to; nothing for the whole company. */
  link: Partial<RecordLink>;
  onClose: () => void;
  onSaved: () => void;
}

export const RecordFormModal: React.FC<RecordFormModalProps> = ({ record, link, onClose, onSaved }) => (
  <HubFormModal
    title={record ? 'Edit note or rule' : 'New note or rule'}
    fields={RECORD_FIELDS}
    saved={record ?? {}}
    isNew={!record}
    loadLatest={record ? () => propertyHub.record(record.id) : undefined}
    onSave={(changes, expectedUpdatedAt) => record
      ? propertyHub.updateRecord(record.id, changes as HubRecordInput, expectedUpdatedAt)
      : propertyHub.addRecord({ ...changes as HubRecordInput, ...link })}
    onClose={onClose}
    onSaved={onSaved}
  />
);
