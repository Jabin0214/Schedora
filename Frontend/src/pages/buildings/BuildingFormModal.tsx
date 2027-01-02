import React from 'react';
import { propertyHub } from '../../api/propertyHub';
import type { Building, BuildingCreate, BuildingUpdate } from '../../types/propertyHub';
import { HubFormModal } from '../properties/HubFormModal';
import { BUILDING_FIELDS } from '../properties/hubFields';

interface BuildingFormModalProps {
  /** null adds a new one. */
  building: Building | null;
  onClose: () => void;
  onSaved: () => void;
}

export const BuildingFormModal: React.FC<BuildingFormModalProps> = ({ building, onClose, onSaved }) => (
  <HubFormModal
    title={building ? 'Edit building' : 'New building'}
    note={building && building.unitCount > 1 && `Shared by all ${building.unitCount} properties in this building.`}
    fields={BUILDING_FIELDS}
    saved={building ?? {}}
    isNew={!building}
    loadLatest={building ? () => propertyHub.building(building.id) : undefined}
    onSave={(changes, expectedUpdatedAt) => building
      ? propertyHub.updateBuilding(building.id, changes as BuildingUpdate, expectedUpdatedAt)
      : propertyHub.addBuilding(changes as BuildingCreate)}
    onClose={onClose}
    onSaved={onSaved}
  />
);
