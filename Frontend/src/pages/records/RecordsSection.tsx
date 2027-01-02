import React, { useState } from 'react';
import { Button, Checkbox } from 'antd';
import { LoadFailed } from '../../components/LoadFailed';
import { DetailSection } from '../properties/DetailSection';
import { RecordFormModal } from './RecordFormModal';
import { RecordRow } from './RecordRow';
import { useRecords } from './useRecords';

const SHOWN = 8;

/** `pageData` is what the page has loaded: when the page is refreshed, so is this section. */
type RecordsSectionProps = { pageData: unknown } & ({ buildingId: number; propertyId?: undefined } | { propertyId: number; buildingId?: undefined });

/** The notes and rules of a building, or those that apply to a property: its own, its tenancies' and its building's. */
export const RecordsSection: React.FC<RecordsSectionProps> = ({ buildingId, propertyId, pageData }) => {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const { records, loading, loadFailed, reload } = useRecords({ buildingId, propertyId, includeArchived }, pageData);
  const shown = showAll ? records : records.slice(0, SHOWN);

  return (
    <DetailSection
      title="Notes & rules"
      count={records.length}
      action={<Button size="small" onClick={() => setAdding(true)} aria-label="Add note or rule">Add</Button>}
    >
      {loadFailed && <LoadFailed what="notes and rules" onRetry={reload} loading={loading} />}
      {records.length === 0 && !loading && !loadFailed && <div className="tasks-empty">Nothing recorded</div>}
      {shown.map(record => (
        <RecordRow
          key={record.id}
          summary={record}
          origin={propertyId === undefined ? undefined : record.buildingId ? 'Building' : record.tenancyId ? 'One tenancy' : undefined}
          onChanged={reload}
        />
      ))}
      <div className="hub-record-more">
        {records.length > shown.length && <Button type="link" onClick={() => setShowAll(true)}>Show {records.length - shown.length} more</Button>}
        <Checkbox checked={includeArchived} onChange={event => setIncludeArchived(event.target.checked)}>Show archived</Checkbox>
      </div>
      {adding && (
        <RecordFormModal
          record={null}
          link={propertyId === undefined ? { buildingId } : { propertyId }}
          onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); reload(); }}
        />
      )}
    </DetailSection>
  );
};
