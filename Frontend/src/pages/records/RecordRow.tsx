import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Button, Spin, Tag, message } from 'antd';
import { isAxiosError } from '../../api';
import { propertyHub } from '../../api/propertyHub';
import { LoadFailed } from '../../components/LoadFailed';
import type { HubRecord, HubRecordSummary } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { formatDay } from '../properties/tenancyText';
import { RecordFormModal } from './RecordFormModal';

// Without the code that shows Markdown, as on a weak signal, the text is still readable.
const MarkdownText = lazy(() => import('../../components/MarkdownText').catch(() => ({
  default: ({ text }: { text: string }) => <div className="record-notes">{text}</div>,
})));

/** The signs of Markdown only get in the way in one line of plain text. */
const withoutMarks = (text: string) => text.replace(/\*\*|`|(^|\s)(#{1,6}|\||\|?[-:| ]*---[-:| ]*)(?=\s)/g, ' ').trim();

interface RecordRowProps {
  summary: HubRecordSummary;
  /** Says that it comes from the building or a tenancy, on the page of a property. */
  origin?: string;
  onChanged: () => void;
}

/** One note or rule. Its text is fetched when it is opened. */
export const RecordRow: React.FC<RecordRowProps> = ({ summary, origin, onChanged }) => {
  const { id, updatedAt } = summary;
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState<HubRecord | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let isCurrent = true;
    propertyHub.record(id).then(
      saved => { if (isCurrent) { setRecord(saved); setLoadFailed(false); } },
      () => { if (isCurrent) setLoadFailed(true); },
    );
    return () => { isCurrent = false; };
  }, [open, id, updatedAt, attempt]);

  const setArchived = async (isArchived: boolean) => {
    setArchiving(true);
    try {
      await propertyHub.updateRecord(id, { isArchived }, record?.updatedAt);
      message.success(isArchived ? 'Archived. "Show archived" brings it back' : 'Restored');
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
    <div className="hub-record">
      <button type="button" className="hub-record-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="due-address">{summary.title}</span>
        {summary.category && <Tag className="record-tag">{summary.category}</Tag>}
        {origin && <Tag className="record-tag">{origin}</Tag>}
        {summary.isArchived && <Tag className="record-tag">Archived</Tag>}
        {!open && <span className="hub-record-snippet">{withoutMarks(summary.snippet)}</span>}
      </button>
      {open && loadFailed && <LoadFailed what="this text" onRetry={() => setAttempt(attempt + 1)} loading={false} />}
      {open && !loadFailed && (record ? (
        <div className="hub-record-body">
          <Suspense fallback={<Spin />}><MarkdownText text={record.body} /></Suspense>
          <div className="due-meta">
            {[record.source && `Source: ${record.source}`, record.verifiedOn && `checked ${formatDay(record.verifiedOn)}`].filter(Boolean).join(' · ')}
          </div>
          <div className="hub-record-actions">
            <Button size="small" onClick={() => setEditing(true)}>Edit</Button>
            <Button size="small" onClick={() => setArchived(!record.isArchived)} disabled={archiving}>{record.isArchived ? 'Restore' : 'Archive'}</Button>
          </div>
        </div>
      ) : <Spin />)}
      {editing && record && (
        <RecordFormModal record={record} link={{}} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged(); }} />
      )}
    </div>
  );
};
