import React from 'react';
import { Button, Tag } from 'antd';
import type { Tenancy } from '../../types/propertyHub';
import { DetailSection, Facts } from './DetailSection';
import { RENEWAL_STATUSES, TENANCY_STATUSES } from './hubFields';
import { formatDay, formatMoney, leaseEndNotice, splitTenancies, tenancyPeriod } from './tenancyText';
import { useTenancyForm } from './useTenancyForm';

interface TenancySectionProps {
  propertyId: number;
  tenancies: Tenancy[];
  onSaved: () => void;
}

const TenancyCard: React.FC<{ tenancy: Tenancy; onEdit: () => void }> = ({ tenancy, onEdit }) => {
  const notice = tenancy.status === 'Active' && !tenancy.isPeriodic ? leaseEndNotice(tenancy.endDate) : null;
  const name = tenancy.tenantNames ?? 'Tenant not recorded';
  return (
    <div className="tenancy-card">
      <div className="tenancy-head">
        <div className="due-main">
          <strong>{tenancy.subUnit && `${tenancy.subUnit} · `}{name}</strong>
          <div className="due-meta">{tenancyPeriod(tenancy)}</div>
          {tenancy.status !== 'Active' && <Tag>{TENANCY_STATUSES[tenancy.status]}</Tag>}
          {tenancy.isPeriodic && <Tag>Periodic</Tag>}
          {notice && <Tag color={notice.overdue ? 'red' : 'orange'}>{notice.text}</Tag>}
          {tenancy.renewalStatus !== 'NotAsked' && <Tag color="blue">{RENEWAL_STATUSES[tenancy.renewalStatus]}</Tag>}
        </div>
        <Button size="small" onClick={onEdit} aria-label={`Edit tenancy of ${name}, ${tenancyPeriod(tenancy)}`}>Edit</Button>
      </div>
      <Facts items={[
        ['Rent', tenancy.weeklyRent === null ? null : `${formatMoney(tenancy.weeklyRent)} a week`],
        ['Bond', tenancy.bond === null ? null : formatMoney(tenancy.bond)],
        ['In advance', tenancy.rentInAdvance === null ? null : formatMoney(tenancy.rentInAdvance)],
        ['Weeks', tenancy.weeks],
        ['Agreement', tenancy.documentPath],
        ['Notes', tenancy.notes],
        ['Source', tenancy.source],
        ['Checked', tenancy.verifiedOn && formatDay(tenancy.verifiedOn)],
      ]} />
    </div>
  );
};

export const CurrentTenancySection: React.FC<TenancySectionProps> = ({ propertyId, tenancies, onSaved }) => {
  const { form, open } = useTenancyForm(onSaved);
  const { current } = splitTenancies(tenancies);
  return (
    <DetailSection
      title="Current tenancy"
      count={current.length > 1 ? current.length : undefined}
      action={<Button size="small" onClick={() => open({ propertyId, tenancy: null })} aria-label="Add tenancy">Add</Button>}
    >
      {current.length === 0 && <div className="tasks-empty">Not recorded</div>}
      {current.map(tenancy => <TenancyCard key={tenancy.id} tenancy={tenancy} onEdit={() => open({ propertyId, tenancy })} />)}
      {form}
    </DetailSection>
  );
};

export const PastTenanciesSection: React.FC<TenancySectionProps> = ({ propertyId, tenancies, onSaved }) => {
  const { form, open } = useTenancyForm(onSaved);
  const { past } = splitTenancies(tenancies);
  return (
    <DetailSection title="Past tenancies" count={past.length}>
      {past.length === 0 ? <div className="tasks-empty">Not recorded</div> : (
        <details className="record-details">
          <summary>Show {past.length} past {past.length === 1 ? 'tenancy' : 'tenancies'}</summary>
          {past.map(tenancy => <TenancyCard key={tenancy.id} tenancy={tenancy} onEdit={() => open({ propertyId, tenancy })} />)}
        </details>
      )}
      {form}
    </DetailSection>
  );
};
