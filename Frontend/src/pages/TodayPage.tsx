import React, { useCallback, useEffect, useState } from 'react';
import { Spin, Tag } from 'antd';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { propertyHub } from '../api/propertyHub';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import type { ExpiringTenancy, Today } from '../types/propertyHub';
import { shortAddress } from '../utils/address';
import { handleApiError } from '../utils/errorHandler';
import { nzToday } from '../utils/nzDate';
import { DetailSection } from './properties/DetailSection';
import { formatDay, noticeDeadline, noticesDue } from './properties/tenancyText';
import { formatPlannedTime, formatTime } from './tasks/agenda';

const SHOWN = 5;

interface PartProps {
  title: string;
  /** Null when this part could not be loaded. */
  rows: React.ReactElement[] | null;
  empty: string;
  /** The page that shows everything. */
  to: string;
  linkText: string;
}

const Part: React.FC<PartProps> = ({ title, rows, empty, to, linkText }) => (
  <DetailSection title={title} count={rows?.length} action={<Link to={to}>{linkText}</Link>}>
    {!rows && <div className="today-failed">Could not be loaded. Refresh to try again.</div>}
    {rows?.length === 0 && <div className="tasks-empty">{empty}</div>}
    {rows?.slice(0, SHOWN)}
    {rows && rows.length > SHOWN && <div className="tasks-empty">and {rows.length - SHOWN} more</div>}
  </DetailSection>
);

const Row: React.FC<{ to: string; address?: string; detail?: React.ReactNode; children?: React.ReactNode }> = ({ to, address, detail, children }) => (
  <div className="record-row">
    <div className="due-main">
      <Link to={to} className="due-address">{address && shortAddress(address)}</Link>
      {detail && <div className="due-meta">{detail}</div>}
    </div>
    <div className="today-end">{children}</div>
  </div>
);

const tenancyRow = (tenancy: ExpiringTenancy, end: React.ReactNode) => (
  <Row key={tenancy.id} to={`/properties/${tenancy.propertyId}`} address={tenancy.propertyAddress} detail={[tenancy.subUnit, tenancy.tenantNames].filter(Boolean).join(' · ')}>
    {end}
  </Row>
);

const TodayPage: React.FC = () => {
  const { getType } = useInspectionTypes();
  const [today, setToday] = useState<Today | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchToday = useCallback(async () => {
    setLoading(true);
    try {
      setToday(await propertyHub.today());
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch what is on today');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchToday();
  }, [fetchToday]);

  const startOfToday = nzToday();
  const isOverdue = ({ scheduledAt }: { scheduledAt?: string }) => dayjs(scheduledAt).isBefore(startOfToday, 'day');
  // Today's visits first, so that older ones cannot push them out of sight.
  const inspections = today?.inspections ? [...today.inspections.filter(task => !isOverdue(task)), ...today.inspections.filter(isOverdue)] : null;
  const count = (value: number | null, one: string, many: string) =>
    value === null ? <span className="today-failed">Could not be loaded</span> : `${value} ${value === 1 ? one : many}`;

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Today</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchToday} />
        </div>
      </div>

      {loadFailed && <LoadFailed what="what is on today" onRetry={fetchToday} loading={loading} />}

      <Spin spinning={loading && !today}>
        {!today ? <div style={{ minHeight: 120 }} /> : (
          <>
            <Part
              title="Inspections"
              to="/tasks"
              linkText="All tasks"
              empty="No visits today"
              rows={inspections && inspections.map(task => (
                <Row key={task.id} to={`/tasks?edit=${task.id}`} address={task.propertyAddress} detail={getType(task.type)?.name}>
                  {isOverdue(task) ? <Tag color="red">{formatPlannedTime(task)}</Tag> : formatTime(task.scheduledAt)}
                </Row>
              ))}
            />
            <Part
              title="Notice to give soon"
              to="/lease-expiry"
              linkText="Lease expiry"
              empty="No notice deadlines within 14 days"
              rows={today.endingTenancies && noticesDue(today.endingTenancies)
                .map(tenancy => tenancyRow(tenancy, <Tag color="orange">Notice by {formatDay(noticeDeadline(tenancy)!.date)}</Tag>))}
            />
            <Part
              title="Renewed, new tenancy not recorded"
              to="/lease-expiry"
              linkText="Lease expiry"
              empty="All renewals are recorded"
              rows={today.unrecordedRenewals && today.unrecordedRenewals.map(tenancy => tenancyRow(tenancy, `${tenancy.daysLeft < 0 ? 'Ended' : 'Ends'} ${formatDay(tenancy.endDate!)}`))}
            />
            <DetailSection title="To catch up on">
              <div className="record-row"><div className="due-main"><Link to="/tasks?view=due" className="due-address">Routine inspections due</Link></div>{count(today.dueInspections, 'property', 'properties')}</div>
              <div className="record-row"><div className="due-main"><Link to="/missing-info" className="due-address">Missing info</Link></div>{count(today.missingInfo, 'entry', 'entries')}</div>
            </DetailSection>
          </>
        )}
      </Spin>
    </div>
  );
};

export default TodayPage;
