import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Popconfirm, Segmented, Select, Spin, Tag, message } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import api, { isAxiosError } from '../api';
import { propertyHub } from '../api/propertyHub';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import { TenantPhoneLinks } from '../components/TenantPhoneLinks';
import { API_ENDPOINTS } from '../config/api';
import type { TenantContact } from '../types/api';
import type { ExpiringTenancy, RenewalStatus } from '../types/propertyHub';
import { shortAddress } from '../utils/address';
import { handleApiError } from '../utils/errorHandler';
import { getTenantPhones } from '../utils/tenantPhone';
import { splitExpiring } from './buildings/buildingText';
import { DetailSection } from './properties/DetailSection';
import { RENEWAL_OPTIONS } from './properties/hubFields';
import { continuedTenancy, daysLeftText, formatDay, needsDecision, noticeDeadline } from './properties/tenancyText';
import { useTenancyForm } from './properties/useTenancyForm';

const NoticeDeadline: React.FC<{ tenancy: ExpiringTenancy }> = ({ tenancy }) => {
  const deadline = noticeDeadline(tenancy);
  if (!deadline) return null;
  if (deadline.daysLeft < 0) return <div className="lease-row-next">Notice period passed</div>;
  const text = `Notice by ${formatDay(deadline.date)}`;
  return deadline.daysLeft <= 7 ? <Tag color="orange">{text}</Tag> : <div>{text}</div>;
};

const LeaseExpiryPage: React.FC = () => {
  const [view, setView] = useState<number | 'decide'>(90);
  const [tenancies, setTenancies] = useState<ExpiringTenancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [savingIds, setSavingIds] = useState<number[]>([]);
  const [unrecorded, setUnrecorded] = useState<ExpiringTenancy[]>([]);
  const [contacts, setContacts] = useState<TenantContact[]>([]);
  const [contactsFailed, setContactsFailed] = useState(false);

  // The longest list is loaded once and narrowed here.
  const fetchTenancies = useCallback(async () => {
    setLoading(true);
    try {
      const [expiring, renewals] = await Promise.all([propertyHub.expiringTenancies(90), propertyHub.unrecordedRenewals()]);
      setTenancies(expiring);
      setUnrecorded(renewals);
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch tenancies');
    } finally {
      setLoading(false);
    }
  }, []);

  // Apart from the tenancies, which are still useful without phone numbers.
  const fetchContacts = useCallback(async () => {
    try {
      setContacts((await api.get<TenantContact[]>(API_ENDPOINTS.tenantContacts)).data);
      setContactsFailed(false);
    } catch {
      setContactsFailed(true);
    }
  }, []);

  const refresh = useCallback(() => {
    fetchTenancies();
    fetchContacts();
  }, [fetchTenancies, fetchContacts]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const { form, open, offerInspection } = useTenancyForm(fetchTenancies);

  const handleSaveError = (error: unknown) => {
    handleApiError(error, 'Not saved. Check the connection and try again.');
    // Someone else was first: show what is saved now.
    if (isAxiosError(error) && error.response?.status === 409) fetchTenancies();
  };

  const changeRenewal = async (tenancy: ExpiringTenancy, renewalStatus: RenewalStatus) => {
    setSavingIds(ids => [...ids, tenancy.id]);
    try {
      const saved = await propertyHub.updateTenancy(tenancy.id, { renewalStatus }, tenancy.updatedAt);
      // Only after saving, so that the list never shows an answer that was not stored.
      setTenancies(current => current.map(t => t.id === tenancy.id ? { ...t, renewalStatus, updatedAt: saved.updatedAt } : t));
      message.success('Saved');
      void offerInspection(tenancy, saved);
    } catch (error) {
      handleSaveError(error);
    } finally {
      setSavingIds(ids => ids.filter(id => id !== tenancy.id));
    }
  };

  const markEnded = async (tenancy: ExpiringTenancy) => {
    try {
      const saved = await propertyHub.updateTenancy(tenancy.id, { status: 'Ended' }, tenancy.updatedAt);
      message.success('Saved');
      fetchTenancies();
      void offerInspection(tenancy, saved);
    } catch (error) {
      handleSaveError(error);
    }
  };

  // They come sorted by end date, which is the order of the notice deadlines too.
  const shown = tenancies.filter(view === 'decide' ? needsDecision : t => t.daysLeft <= view);
  const withoutNew = view === 'decide' ? [] : unrecorded;
  const { overdue, upcoming } = splitExpiring(shown);

  const renderPhones = (propertyId: number) => {
    const all = contacts.filter(contact => contact.propertyId === propertyId);
    const former = all.filter(contact => contact.isFormer);
    return (
      <>
        <TenantPhoneLinks contacts={all.filter(contact => !contact.isFormer)} />
        {getTenantPhones(former).length > 0 && <div className="due-meta">Former tenant</div>}
        <TenantPhoneLinks contacts={former} />
      </>
    );
  };

  const renderTenancy = (tenancy: ExpiringTenancy) => {
    const address = shortAddress(tenancy.propertyAddress);
    const isRenewed = tenancy.status === 'Renewed';
    return (
      <div className="record-row lease-row" key={tenancy.id}>
        <div className="due-main">
          <Link to={`/properties/${tenancy.propertyId}`} className="due-address">{address}</Link>
          {tenancy.subUnit && <span className="task-area">{tenancy.subUnit}</span>}
          <div className="due-meta">{tenancy.tenantNames ?? 'Tenant not recorded'}</div>
          {renderPhones(tenancy.propertyId)}
        </div>
        <div className="lease-row-end">
          <div>{formatDay(tenancy.endDate!)}</div>
          {isRenewed
            ? <Tag color="red">New tenancy not recorded</Tag>
            : <Tag color={tenancy.daysLeft < 0 ? 'red' : tenancy.daysLeft <= 30 ? 'orange' : undefined}>{daysLeftText(tenancy.daysLeft)}</Tag>}
          {!isRenewed && <NoticeDeadline tenancy={tenancy} />}
          {tenancy.nextTenancyStart && <div className="lease-row-next">Next tenant from {formatDay(tenancy.nextTenancyStart)}</div>}
        </div>
        {isRenewed ? (
          <div className="lease-row-renewal">
            <Button onClick={() => open({ propertyId: tenancy.propertyId, tenancy: null, start: continuedTenancy(tenancy), note: address })}>Add new tenancy</Button>
            <Popconfirm
              title="No new tenancy to record?"
              description="The old tenancy is set to Ended and leaves this list."
              okText="Set to Ended"
              onConfirm={() => markEnded(tenancy)}
            >
              <Button type="text">Not needed</Button>
            </Popconfirm>
          </div>
        ) : <Select<RenewalStatus>
          className="lease-row-renewal"
          aria-label={`Renewal of ${address}${tenancy.subUnit ? ` ${tenancy.subUnit}` : ''}`}
          value={tenancy.renewalStatus}
          options={RENEWAL_OPTIONS as { value: RenewalStatus; label: string }[]}
          loading={savingIds.includes(tenancy.id)}
          disabled={savingIds.includes(tenancy.id)}
          onChange={value => changeRenewal(tenancy, value)}
        />}
        <Button type="text" icon={<EditOutlined />} aria-label={`Edit tenancy of ${address}`} onClick={() => open({ propertyId: tenancy.propertyId, tenancy, note: address })} />
      </div>
    );
  };

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Lease expiry</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={refresh} />
        </div>
      </div>

      <div className="list-filters">
        <Segmented<number | 'decide'>
          aria-label="Show tenancies"
          value={view}
          onChange={setView}
          options={[...[30, 60, 90].map(value => ({ value, label: `${value} days` })), { value: 'decide' as const, label: 'Needs a decision' }]}
        />
        <span className="list-count">{shown.length} {shown.length === 1 ? 'tenancy' : 'tenancies'}</span>
      </div>

      {loadFailed && <LoadFailed what="tenancies" onRetry={fetchTenancies} loading={loading} />}

      {contactsFailed && <p className="hub-form-note">Tenant phone numbers could not be loaded. Refresh to try again.</p>}

      {view === 'decide' && <p className="hub-form-note">Notice can still be given and the renewal is not settled. A reminder only; nothing is sent.</p>}

      <Spin spinning={loading}>
        {withoutNew.length > 0 && (
          <DetailSection title="New tenancy not recorded" count={withoutNew.length}>
            <p className="hub-form-note">Renewed, but the tenancy that follows is missing.</p>
            {withoutNew.map(renderTenancy)}
          </DetailSection>
        )}
        {shown.length === 0 && withoutNew.length === 0 && !loading && !loadFailed && (
          <Empty description={view === 'decide' ? 'No tenancies need a decision' : `No tenancies end within ${view} days`} />
        )}
        {overdue.length > 0 && (
          <DetailSection title="Past the end date" count={overdue.length}>
            <p className="hub-form-note">Still marked active. Edit the tenancy and set it to Renewed or Ended.</p>
            {overdue.map(renderTenancy)}
          </DetailSection>
        )}
        {upcoming.length > 0 && <DetailSection title="Ending soon" count={upcoming.length}>{upcoming.map(renderTenancy)}</DetailSection>}
      </Spin>

      {form}
    </div>
  );
};

export default LeaseExpiryPage;
