import React, { useState } from 'react';
import { Button, Tag, Typography, message } from 'antd';
import { isAxiosError } from '../../api';
import { propertyHub } from '../../api/propertyHub';
import type { HubDocument, HubDocumentInput } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { DOCUMENT_FIELDS } from '../properties/hubFields';
import { HubFormModal } from '../properties/HubFormModal';
import { formatDay } from '../properties/tenancyText';

interface DocumentRowProps {
  document: HubDocument;
  /** Says that it comes from the building or a tenancy, on the page of a property. */
  origin?: string;
  onChanged: () => void;
}

/** Where one file is kept. */
export const DocumentRow: React.FC<DocumentRowProps> = ({ document, origin, onChanged }) => {
  const { id, title, isArchived, updatedAt } = document;
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const toggleArchived = async () => {
    setArchiving(true);
    try {
      await propertyHub.updateDocument(id, { isArchived: !isArchived }, updatedAt);
      message.success(isArchived ? 'Restored' : 'Archived. "Show archived" brings it back');
      onChanged();
    } catch (error) {
      handleApiError(error, 'Not saved. Check the connection and try again.');
      // Someone else was first: show what is saved now.
      if (isAxiosError(error) && error.response?.status === 409) onChanged();
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="hub-document">
      <div>
        <span className="due-address">{title}</span>
        <Tag className="record-tag">{document.kind}</Tag>
        {origin && <Tag className="record-tag">{origin}</Tag>}
        {isArchived && <Tag className="record-tag">Archived</Tag>}
        {document.documentDate && <span className="due-meta">{formatDay(document.documentDate)}</span>}
      </div>
      <Typography.Text type="secondary" copyable={{ text: document.filePath, tooltips: ['Copy path', 'Copied'] }}>{document.filePath}</Typography.Text>
      <div className="hub-record-actions">
        <Button size="small" onClick={() => setEditing(true)} aria-label={`Edit file ${title}`}>Edit</Button>
        <Button size="small" onClick={toggleArchived} disabled={archiving} aria-label={`${isArchived ? 'Restore' : 'Archive'} file ${title}`}>
          {isArchived ? 'Restore' : 'Archive'}
        </Button>
      </div>
      {editing && (
        <HubFormModal
          title="Edit file entry"
          fields={DOCUMENT_FIELDS}
          saved={document}
          loadLatest={() => propertyHub.document(id)}
          onSave={(changes, expectedUpdatedAt) => propertyHub.updateDocument(id, changes as HubDocumentInput, expectedUpdatedAt)}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); onChanged(); }}
        />
      )}
    </div>
  );
};
