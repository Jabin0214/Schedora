import React, { useEffect, useState } from 'react';
import { Button, Checkbox } from 'antd';
import { propertyHub } from '../../api/propertyHub';
import { LoadFailed } from '../../components/LoadFailed';
import type { HubDocument } from '../../types/propertyHub';
import { DetailSection } from '../properties/DetailSection';
import { DocumentRow } from './DocumentRow';

const SHOWN = 8;

/** `pageData` is what the page has loaded: when the page is refreshed, so is this section. */
type DocumentsSectionProps = { pageData: unknown } & (
  { buildingId: number; propertyId?: undefined } | { propertyId: number; buildingId?: undefined });

/** Where the agreements and other files are kept. They are not in Schedora, so there is a path to copy and no link. */
export const DocumentsSection: React.FC<DocumentsSectionProps> = ({ buildingId, propertyId, pageData }) => {
  const [documents, setDocuments] = useState<HubDocument[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    propertyHub.documents({ buildingId, propertyId, includeArchived }).then(
      found => { if (isCurrent) { setDocuments(found); setLoadFailed(false); } },
      () => { if (isCurrent) setLoadFailed(true); },
    );
    return () => { isCurrent = false; };
  }, [buildingId, propertyId, includeArchived, pageData, attempt]);

  const shown = showAll ? documents ?? [] : (documents ?? []).slice(0, SHOWN);
  const origin = (document: HubDocument) =>
    propertyId === undefined ? undefined : document.buildingId ? 'Building' : document.tenancyId ? 'One tenancy' : undefined;

  return (
    <DetailSection title="Files" count={documents?.length}>
      {loadFailed && <LoadFailed what="files" onRetry={() => setAttempt(attempt + 1)} loading={false} />}
      {documents?.length === 0 && !loadFailed && <div className="tasks-empty">No files recorded</div>}
      {shown.map(document => (
        <DocumentRow key={document.id} document={document} origin={origin(document)} onChanged={() => setAttempt(attempt => attempt + 1)} />
      ))}
      <div className="hub-record-more">
        {documents && documents.length > shown.length && (
          <Button type="link" onClick={() => setShowAll(true)}>Show {documents.length - shown.length} more</Button>
        )}
        <Checkbox checked={includeArchived} onChange={event => setIncludeArchived(event.target.checked)}>Show archived</Checkbox>
      </div>
    </DetailSection>
  );
};
