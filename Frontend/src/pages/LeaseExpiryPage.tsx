import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Segmented, Select, Spin, Tag, message } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { propertyHub } from '../api/propertyHub';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import type { ExpiringTenancy, RenewalStatus, TenancyInput } from '../types/propertyHub';
import { shortAddress } from '../utils/address';
import { handleApiError } from '../utils/errorHandler';
import { splitExpiring } from './buildings/buildingText';
import { DetailSection } from './properties/DetailSection';
import { HubFormModal } from './properties/HubFormModal';
import { RENEWAL_OPTIONS, TENANCY_FIELDS } from './properties/hubFields';
import { daysLeftText, formatDay } from './properties/tenancyText';

const LeaseExpiryPage: React.FC = () => {
  const [days, setDays] = useState(90);
  const [tenancies, setTenancies] = useState<ExpiringTenancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [savingIds, setSavingIds] = useState<number[]>([]);
  const [editing, setEditing] = useState<ExpiringTenancy | null>(null);

  // The longest list is loaded once and narrowed here.
  const fetchTenancies = useCallback(async () => {
    setLoading(true);
    try {
      setTenancies(await propertyHub.expiringTenancies(90));
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch tenancies');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTenancies();
  }, [fetchTenancies]);

  const changeRenewal = async (tenancy: ExpiringTenancy, renewalStatus: RenewalStatus) => {
    setSavingIds(ids => [...ids, tenancy.id]);
    try {
      await propertyHub.updateTenancy(tenancy.id, { renewalStatus });
      // Only after saving, so that the list never shows an answer that was not stored.
      setTenancies(current => current.map(t => t.id === tenancy.id ? { ...t, renewalStatus } : t));
      message.success('Saved');
    } catch (error) {
      handleApiError(error, 'Not saved. Check the connection and try again.');
    } finally {
      setSavingIds(ids => ids.filter(id => id !== tenancy.id));
    }
  };

  const shown = tenancies.filter(t => t.daysLeft <= days);
  const { overdue, upcoming } = splitExpiring(shown);

  const renderTenancy = (tenancy: ExpiringTenancy) => {
    const address = shortAddress(tenancy.propertyAddress);
    return (
      <div className="record-row lease-row" key={tenancy.id}>
        <div className="due-main">
          <Link to={`/properties/${tenancy.propertyId}`} className="due-address">{address}</Link>
          {tenancy.subUnit && <span className="task-area">{tenancy.subUnit}</span>}
          <div className="due-meta">{tenancy.tenantNames ?? 'Tenant not recorded'}</div>
        </div>
        <div className="lease-row-end">
          <div>{formatDay(tenancy.endDate!)}</div>
          <Tag color={tenancy.daysLeft < 0 ? 'red' : tenancy.daysLeft <= 30 ? 'orange' : undefined}>{daysLeftText(tenancy.daysLeft)}</Tag>
        </div>
        <Select<RenewalStatus>
          className="lease-row-renewal"
          aria-label={`Renewal of ${address}${tenancy.subUnit ? ` ${tenancy.subUnit}` : ''}`}
          value={tenancy.renewalStatus}
          options={RENEWAL_OPTIONS as { value: RenewalStatus; label: string }[]}
          loading={savingIds.includes(tenancy.id)}
          disabled={savingIds.includes(tenancy.id)}
          onChange={value => changeRenewal(tenancy, value)}
        />
        <Button type="text" icon={<EditOutlined />} aria-label={`Edit tenancy of ${address}`} onClick={() => setEditing(tenancy)} />
      </div>
    );
  };

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Lease expiry</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchTenancies} />
        </div>
      </div>

      <div className="list-filters">
        <Segmented<number>
          aria-label="Ending within"
          value={days}
          onChange={setDays}
          options={[30, 60, 90].map(value => ({ value, label: `${value} days` }))}
        />
        <span className="list-count">{shown.length} {shown.length === 1 ? 'tenancy' : 'tenancies'}</span>
      </div>

      {loadFailed && <LoadFailed what="tenancies" onRetry={fetchTenancies} loading={loading} />}

      <Spin spinning={loading}>
        {shown.length === 0 && !loading && !loadFailed && <Empty description={`No tenancies end within ${days} days`} />}
        {overdue.length > 0 && (
          <DetailSection title="Past the end date" count={overdue.length}>
            <p className="hub-form-note">Still marked active. Edit the tenancy and set it to Renewed or Ended.</p>
            {overdue.map(renderTenancy)}
          </DetailSection>
        )}
        {upcoming.length > 0 && <DetailSection title="Ending soon" count={upcoming.length}>{upcoming.map(renderTenancy)}</DetailSection>}
      </Spin>

      {editing && (
        <HubFormModal
          title="Edit tenancy"
          note={shortAddress(editing.propertyAddress)}
          fields={TENANCY_FIELDS}
          saved={editing}
          loadLatest={() => propertyHub.tenancy(editing)}
          onSave={changes => propertyHub.updateTenancy(editing.id, changes as TenancyInput)}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); fetchTenancies(); }}
        />
      )}
    </div>
  );
};

export default LeaseExpiryPage;
