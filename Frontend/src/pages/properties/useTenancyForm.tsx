import React, { useRef, useState } from 'react';
import { propertyHub } from '../../api/propertyHub';
import type { Tenancy, TenancyInput } from '../../types/propertyHub';
import { HubFormModal } from './HubFormModal';
import { TENANCY_FIELDS } from './hubFields';
import { continuedTenancy } from './tenancyText';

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

/** The form for one tenancy. Setting one to Renewed continues with the form for the tenancy that follows it. */
export function useTenancyForm(onSaved: () => void) {
  const [open, setOpen] = useState<OpenForm | null>(null);
  const next = useRef<OpenForm | null>(null);

  const save = async ({ propertyId, tenancy, note }: OpenForm, changes: TenancyInput, expectedUpdatedAt?: string | null) => {
    next.current = null;
    if (!tenancy) return propertyHub.addTenancy(propertyId, changes);
    const saved = await propertyHub.updateTenancy(tenancy.id, changes, expectedUpdatedAt);
    if (tenancy.status !== 'Renewed' && saved.status === 'Renewed' && await lacksNewTenancy(saved.id))
      next.current = {
        propertyId, tenancy: null, start: continuedTenancy(saved),
        note: <>{note && <>{note}<br /></>}The old tenancy is saved as Renewed. Now record the new one. If you cancel, Lease expiry keeps a reminder.</>,
      };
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
      onSaved={() => { setOpen(next.current); onSaved(); }}
    />
  );
  return { form, open: setOpen };
}
