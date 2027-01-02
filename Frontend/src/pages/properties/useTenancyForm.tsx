import React, { useRef, useState } from 'react';
import { propertyHub } from '../../api/propertyHub';
import type { Tenancy, TenancyInput } from '../../types/propertyHub';
import { HubFormModal } from './HubFormModal';
import { TENANCY_FIELDS } from './hubFields';
import { continuedTenancy } from './tenancyText';
import { useInspectionOffer } from './useInspectionOffer';

interface OpenForm {
  propertyId: number;
  /** Null for a new tenancy. */
  tenancy: Tenancy | null;
  /** What a new tenancy starts with. */
  start?: TenancyInput;
  note?: React.ReactNode;
}

const NEW_TENANCY: TenancyInput = { status: 'Active', renewalStatus: 'NotAsked' };

/** When this cannot be found out, asking once too often is better than a renewal nobody records. */
const lacksNewTenancy = async (id: number) => {
  try {
    return (await propertyHub.unrecordedRenewals()).some(t => t.id === id);
  } catch {
    return true;
  }
};

/**
 * The form for one tenancy. Setting one to Renewed continues with the form for the tenancy that follows it.
 * When tenants move in or out, it asks whether to plan the inspection.
 */
export function useTenancyForm(onSaved: () => void) {
  const [open, setOpen] = useState<OpenForm | null>(null);
  const next = useRef<OpenForm | null>(null);
  const saved = useRef<Tenancy | null>(null);
  const { question, offerInspection } = useInspectionOffer();

  const save = async ({ propertyId, tenancy, note }: OpenForm, changes: TenancyInput, expectedUpdatedAt?: string | null) => {
    next.current = null;
    const result = tenancy
      ? await propertyHub.updateTenancy(tenancy.id, changes, expectedUpdatedAt)
      : await propertyHub.addTenancy(propertyId, changes);
    saved.current = result;
    if (tenancy && tenancy.status !== 'Renewed' && result.status === 'Renewed' && await lacksNewTenancy(result.id))
      next.current = {
        propertyId, tenancy: null, start: continuedTenancy(result),
        note: <>{note && <>{note}<br /></>}The old tenancy is saved as Renewed. Now record the new one. If you cancel, Lease expiry keeps a reminder.</>,
      };
  };

  const handleSaved = ({ tenancy, start }: OpenForm) => {
    setOpen(next.current);
    onSaved();
    // After a renewal the same tenants stay, so nobody moves in.
    if (saved.current && !start) void offerInspection(tenancy, saved.current);
  };

  const savedTenancy = open?.tenancy;
  const form = open && (
    <HubFormModal
      key={`${open.tenancy?.id ?? 'new'}`}
      title={open.tenancy ? 'Edit tenancy' : 'New tenancy'}
      note={open.note}
      fields={TENANCY_FIELDS}
      saved={open.tenancy ?? open.start ?? NEW_TENANCY}
      isNew={!open.tenancy}
      loadLatest={savedTenancy ? () => propertyHub.tenancy(savedTenancy) : undefined}
      onSave={(changes, expectedUpdatedAt) => save(open, changes as TenancyInput, expectedUpdatedAt)}
      onClose={() => setOpen(null)}
      onSaved={() => handleSaved(open)}
    />
  );
  return { form: <>{form}{question}</>, open: setOpen, offerInspection };
}
