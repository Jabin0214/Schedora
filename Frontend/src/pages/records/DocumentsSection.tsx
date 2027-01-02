import React, { useEffect, useState } from 'react';
import { Button, Tag, Typography } from 'antd';
import { propertyHub } from '../../api/propertyHub';
import { LoadFailed } from '../../components/LoadFailed';
import type { HubDocument } from '../../types/propertyHub';
import { DetailSection } from '../properties/DetailSection';
import { formatDay } from '../properties/tenancyText';

const SHOWN = 8;

/** `pageData` is what the page has loaded: when the page is refreshed, so is this section. */
type DocumentsSectionProps = { pageData: unknown } & (
  { buildingId: number; propertyId?: undefined } | { propertyId: number; buildingId?: undefined });

/** Where the agreements and other files are kept. They are not in Schedora, so there is a path to copy and no link. */
export const DocumentsSection: React.FC<DocumentsSectionProps> = ({ buildingId, propertyId, pageData }) => {
  const [documents, setDocuments] = useState<HubDocument[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    propertyHub.documents({ buildingId, propertyId }).then(
      found => { if (isCurrent) { setDocuments(found); setLoadFailed(false); } },
      () => { if (isCurrent) setLoadFailed(true); },
    );
    return () => { isCurrent = false; };
  }, [buildingId, propertyId, pageData, attempt]);

  const shown = showAll ? documents ?? [] : (documents ?? []).slice(0, SHOWN);
  const origin = (document: HubDocument) =>
    propertyId === undefined ? null : document.buildingId ? 'Building' : document.tenancyId ? 'One tenancy' : null;

  return (
    <DetailSection title="Files" count={documents?.length}>
      {loadFailed && <LoadFailed what="files" onRetry={() => setAttempt(attempt + 1)} loading={false} />}
      {documents?.length === 0 && !loadFailed && <div className="tasks-empty">No files recorded</div>}
      {shown.map(document => (
        <div className="hub-document" key={document.id}>
          <div>
            <span className="due-address">{document.title}</span>
            <Tag className="record-tag">{document.kind}</Tag>
            {origin(document) && <Tag className="record-tag">{origin(document)}</Tag>}
            {document.documentDate && <span className="due-meta">{formatDay(document.documentDate)}</span>}
          </div>
          <Typography.Text type="secondary" copyable={{ text: document.filePath, tooltips: ['Copy path', 'Copied'] }}>{document.filePath}</Typography.Text>
        </div>
      ))}
      {documents && documents.length > shown.length && (
        <Button type="link" onClick={() => setShowAll(true)}>Show {documents.length - shown.length} more</Button>
      )}
    </DetailSection>
  );
};
