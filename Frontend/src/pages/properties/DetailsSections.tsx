import React, { useState } from 'react';
import { Button } from 'antd';
import { Link } from 'react-router-dom';
import { propertyHub } from '../../api/propertyHub';
import { EmailLink } from '../../components/EmailLink';
import type { Building, PropertyDetails, PropertyDetailsUpdate } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { BuildingFormModal } from '../buildings/BuildingFormModal';
import { buildingTitle } from '../buildings/buildingText';
import { DetailSection, Facts } from './DetailSection';
import { HubFormModal } from './HubFormModal';
import { ACCESS_FIELDS, UNIT_TYPES, UTILITY_FIELDS, unitFields } from './hubFields';
import { formatDay, paymentReference } from './tenancyText';

type Editing = 'access' | 'utilities' | 'unit' | 'building' | null;

/** Keys, utilities, unit details and the building of one property. */
export const DetailsSections: React.FC<{ details: PropertyDetails; onSaved: () => void }> = ({ details, onSaved }) => {
  const [editing, setEditing] = useState<Editing>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [opening, setOpening] = useState(false);
  const { building } = details;

  const close = () => setEditing(null);
  const handleSaved = () => { close(); onSaved(); };
  const loadLatest = () => propertyHub.details(details.propertyId);
  const save = (changes: object, expectedUpdatedAt?: string | null) =>
    propertyHub.updateDetails(details.propertyId, changes as PropertyDetailsUpdate, expectedUpdatedAt);

  const editUnit = async () => {
    setOpening(true);
    try {
      setBuildings(await propertyHub.buildings());
      setEditing('unit');
    } catch (error) {
      handleApiError(error, 'Failed to fetch buildings');
    } finally {
      setOpening(false);
    }
  };

  const editButton = (label: string, isEmpty: boolean, onClick: () => void, loading = false) => (
    <Button size="small" onClick={onClick} loading={loading} aria-label={`${isEmpty ? 'Add' : 'Edit'} ${label}`}>{isEmpty ? 'Add' : 'Edit'}</Button>
  );
  const isEmpty = (fields: { name: keyof PropertyDetailsUpdate }[]) => fields.every(({ name }) => details[name] === null);

  return (
    <>
      <DetailSection title="Keys & access" action={editButton('keys and access', isEmpty(ACCESS_FIELDS), () => setEditing('access'))}>
        <Facts items={[
          ...ACCESS_FIELDS.map(({ name, label }): [string, React.ReactNode] => [label, details[name]]),
          ['Building access', building?.accessNotes],
        ]} />
      </DetailSection>

      <DetailSection title="Utilities" action={editButton('utilities', isEmpty(UTILITY_FIELDS), () => setEditing('utilities'))}>
        <Facts items={[
          ['Only this property', details.utilityOverrides],
          ['Cold water', building?.coldWater],
          ['Hot water', building?.hotWater],
          ['Power', building?.power],
          ['Internet', building?.internet],
        ]} />
      </DetailSection>

      <DetailSection title="Unit details" action={editButton('unit details', details.updatedAt === null, editUnit, opening)}>
        <Facts items={details.updatedAt === null ? [] : [
          ['Unit', details.unitNumber],
          ['Type', [UNIT_TYPES[details.unitType], details.dwellingType].filter(Boolean).join(' · ')],
          ['Bedrooms', details.bedrooms],
          ['Maximum people', details.maxPersons],
          ['Payment reference', paymentReference(details)],
          ['Chattels', details.chattels],
          ['Source', details.source],
          ['Checked', details.verifiedOn && formatDay(details.verifiedOn)],
        ]} />
      </DetailSection>

      <DetailSection
        title="Building"
        action={building ? editButton('building', false, () => setEditing('building')) : editButton('building', true, editUnit, opening)}
      >
        <Facts items={building ? [
          ['Name', <Link to={`/buildings/${building.id}`}>{buildingTitle(building)}</Link>],
          ['Address', [building.streetAddress, building.suburb, building.postcode].filter(Boolean).join(', ')],
          ['Manager', building.managerName],
          ['Phone', building.managerPhone && <a href={`tel:${building.managerPhone.replace(/[^\d+]/g, '')}`}>{building.managerPhone}</a>],
          ['Email', building.managerEmail && <EmailLink email={building.managerEmail} />],
          ['Body corporate', building.bodyCorporateNumber],
          ['Notes', building.notes],
          ['Checked', building.verifiedOn && formatDay(building.verifiedOn)],
        ] : []} />
      </DetailSection>

      {editing === 'access' && (
        <HubFormModal title="Keys & access" fields={ACCESS_FIELDS} saved={details} loadLatest={loadLatest} onSave={save} onClose={close} onSaved={handleSaved} />
      )}
      {editing === 'utilities' && (
        <HubFormModal title="Utilities" fields={UTILITY_FIELDS} saved={details} loadLatest={loadLatest} onSave={save} onClose={close} onSaved={handleSaved} />
      )}
      {editing === 'unit' && (
        <HubFormModal title="Unit details" fields={unitFields(buildings)} saved={details} loadLatest={loadLatest} onSave={save} onClose={close} onSaved={handleSaved} />
      )}
      {editing === 'building' && building && (
        <BuildingFormModal building={building} onClose={close} onSaved={handleSaved} />
      )}
    </>
  );
};
