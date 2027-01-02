import React, { useState } from 'react';
import { Button } from 'antd';
import { Link } from 'react-router-dom';
import { propertyHub } from '../../api/propertyHub';
import type { PropertyDetails, PropertyDetailsUpdate } from '../../types/propertyHub';
import { Facts } from '../properties/DetailSection';
import { HubFormModal } from '../properties/HubFormModal';
import { ACCESS_FIELDS } from '../properties/hubFields';

/** Keys and how to get in. Loaded when it is opened, and on its own, so a failure never gets in the way of the report. */
export const AccessDetails: React.FC<{ propertyId: number }> = ({ propertyId }) => {
  const [details, setDetails] = useState<PropertyDetails | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = async () => {
    setLoadFailed(false);
    try {
      setDetails(await propertyHub.details(propertyId));
    } catch {
      setLoadFailed(true);
    }
  };

  const building = details?.building;
  const missing = <span className="due-meta">Not recorded</span>;
  return (
    <details className="inspect-access" onToggle={event => { if (event.currentTarget.open) load(); }}>
      <summary>Keys &amp; access</summary>
      {loadFailed && (
        <div role="status">
          Could not be loaded. <Button size="small" onClick={load}>Try again</Button>
        </div>
      )}
      {!details && !loadFailed && <div className="tasks-empty">Loading…</div>}
      {details && (
        <>
          <Facts items={[
            ...ACCESS_FIELDS.map(({ name, label }): [string, React.ReactNode] => [label, details[name] ?? missing]),
            ['Building access', building?.accessNotes ?? (
              <>{missing} <Link to={building ? `/buildings/${building.id}` : `/properties/${propertyId}`}>{building ? 'Open building' : 'Choose building'}</Link></>
            )],
          ]} />
          <Button size="small" onClick={() => setEditing(true)}>Edit keys and access</Button>
        </>
      )}
      {editing && details && (
        <HubFormModal
          title="Keys & access"
          fields={ACCESS_FIELDS}
          saved={details}
          onSave={async (changes, expectedUpdatedAt) =>
            setDetails(await propertyHub.updateDetails(propertyId, changes as PropertyDetailsUpdate, expectedUpdatedAt))}
          onClose={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      )}
    </details>
  );
};
