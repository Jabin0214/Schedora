import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { DatePicker, Button, Dropdown, Modal, Spin, Empty, Tag, Tooltip, message, Input } from 'antd';
import type { MenuProps } from 'antd';
import { FilePdfOutlined, SearchOutlined, CopyOutlined, DeleteOutlined, EditOutlined, MoreOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import api from '../api';
import dayjs, { Dayjs } from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import { API_ENDPOINTS, EXTERNAL_LINKS } from '../config/api';
import { copyText } from '../utils/copyText';
import { splitAddress } from '../utils/address';
import { getInspectionRecord } from '../utils/inspectionRecordNotes';
import { handleApiError } from '../utils/errorHandler';
import type { InspectionRecordDto, Property } from '../types/api';
import { IndTitle } from '../components/shared';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import { RecordEditModal } from './history/RecordEditModal';
import { formatTime } from './tasks/agenda';
import { getRecordWorkUnits, openWorkReport, summarizeRecords } from './history/workReport';

dayjs.extend(isoWeek);

const { RangePicker } = DatePicker;

const RECORDS_SHOWN = 100;

/** Newest day first, and within a day in the order of the visits. */
function groupByDay(records: InspectionRecordDto[]) {
  const days = new Map<string, InspectionRecordDto[]>();
  for (const record of records) {
    const key = dayjs(record.executionDate).format('YYYY-MM-DD');
    days.set(key, [...(days.get(key) ?? []), record]);
  }
  return Array.from(days, ([key, items]) => ({
    key,
    records: items.sort((a, b) => dayjs(a.executionDate).valueOf() - dayjs(b.executionDate).valueOf()),
  })).sort((a, b) => b.key.localeCompare(a.key));
}

const HistoryPage: React.FC = () => {
  const { getType, types } = useInspectionTypes();
  const [records,    setRecords]    = useState<InspectionRecordDto[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const historyRequestRef = useRef(0);
  const [editing, setEditing] = useState<InspectionRecordDto | null>(null);
  const [shownCount, setShownCount] = useState(RECORDS_SHOWN);
  const [modal, modalHolder] = Modal.useModal();
  const [dateRange,  setDateRange]  = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(13, 'day'),
    dayjs(),
  ]);
  const [searchText,    setSearchText]    = useState('');
  const [searchResults, setSearchResults] = useState<InspectionRecordDto[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchFailed,  setSearchFailed]  = useState(false);

  const displayRecords = searchText.trim() ? searchResults : records;
  const unmanagedIds = new Set(properties.filter(p => p.isActive === false).map(p => p.id));

  useEffect(() => {
    api.get<Property[]>(API_ENDPOINTS.properties, { params: { includeInactive: true } })
      .then(res => setProperties(res.data))
      .catch(error => handleApiError(error, 'Failed to fetch properties'));
  }, []);

  useEffect(() => {
    const q = searchText.trim();
    setSearchFailed(false);
    if (!q) { setSearchResults([]); setSearchLoading(false); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await api.get<InspectionRecordDto[]>(API_ENDPOINTS.inspectionRecords, {
          params: { address: q },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setSearchResults(res.data);
      } catch (error) {
        if (controller.signal.aborted) return;
        // Records of the previous search must not pass for this one.
        setSearchResults([]);
        setSearchFailed(true);
        handleApiError(error, 'Failed to search');
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchText]);

  const fetchHistoryTasks = useCallback(async () => {
    // The work report pairs these records with the selected dates, so records of an
    // earlier range must not stay behind when a newer range is slow or fails.
    const requestId = ++historyRequestRef.current;
    setLoading(true);
    try {
      const [start, end] = dateRange;
      const res = await api.get<InspectionRecordDto[]>(API_ENDPOINTS.inspectionRecords, {
        params: {
          startDate: start.startOf('day').toISOString(),
          endDate:   end.endOf('day').toISOString(),
        },
      });
      if (requestId !== historyRequestRef.current) return;
      setRecords(res.data);
      setLoadFailed(false);
    } catch (error) {
      if (requestId !== historyRequestRef.current) return;
      setRecords([]);
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch history');
    } finally {
      if (requestId === historyRequestRef.current) setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    fetchHistoryTasks();
  }, [fetchHistoryTasks]);

  const stats = useMemo(() => summarizeRecords(records, ...dateRange), [dateRange, records]);
  const countByType = types
    .map(type => ({ name: type.name, count: records.filter(r => r.type === type.id).length }))
    .filter(({ count }) => count > 0);

  const handleSaved = async (updated: InspectionRecordDto) => {
    setEditing(null);
    setSearchResults(prev => prev
      .map(r => (r.id === updated.id ? updated : r))
      .filter(r => (r.propertyAddress ?? '').toLowerCase().includes(searchText.trim().toLowerCase())));
    // A new date can move the record into or out of the selected range, which the totals and work report follow.
    await fetchHistoryTasks();
  };

  const deleteRecord = async (record: InspectionRecordDto) => {
    try {
      await api.delete(`${API_ENDPOINTS.inspectionRecords}/${record.id}`);
      setRecords(prev => prev.filter(r => r.id !== record.id));
      setSearchResults(prev => prev.filter(r => r.id !== record.id));
      message.success('Record deleted');
    } catch (error) {
      handleApiError(error, 'Failed to delete record');
    }
  };

  const copyNotes = async (record: InspectionRecordDto) => {
    try {
      await navigator.clipboard.writeText(getInspectionRecord(record.notes ?? ''));
      message.success('检查记录 已复制');
    } catch {
      message.error('复制失败');
    }
  };

  const confirmDelete = (record: InspectionRecordDto) => {
    modal.confirm({
      title: 'Delete this record?',
      content: `${dayjs(record.executionDate).format('D MMM YYYY')} · ${record.propertyAddress ?? ''}. This cannot be undone.`,
      okText: 'Delete',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: () => deleteRecord(record),
    });
  };

  const exportReport = () => {
    if (!openWorkReport(records, types, dateRange)) {
      message.error('The browser blocked the report window — allow pop-ups for this site and try again');
    }
  };

  const renderRecord = (record: InspectionRecordDto) => {
    const { street, area } = splitAddress(record.propertyAddress);
    const type = getType(record.type);
    const units = getRecordWorkUnits(record);
    const menu: MenuProps = {
      items: [
        { key: 'edit', icon: <EditOutlined />, label: 'Edit' },
        { key: 'copy', icon: <CopyOutlined />, label: 'Copy date and address' },
        { type: 'divider' },
        { key: 'delete', icon: <DeleteOutlined />, label: 'Delete', danger: true },
      ],
      onClick: ({ key }) => {
        if (key === 'edit') setEditing(record);
        else if (key === 'copy') copyText(`${dayjs(record.executionDate).format('DMMMYYYY')}:${record.propertyAddress ?? ''}`);
        else confirmDelete(record);
      },
    };
    return (
      <div className="record-row history-row" key={record.id} onDoubleClick={() => setEditing(record)}>
        <div className="history-time">{formatTime(record.executionDate)}</div>
        <div className="due-main history-main">
          <Link to={`/properties/${record.propertyId}`} className="due-address" title={record.propertyAddress}>{street}</Link>
          {area && <span className="task-area">{area}</span>}
          <div className="history-tags">
            <Tag color={type?.color}>{type?.name ?? `Type ${record.type}`}</Tag>
            <Tag color={record.isCharged ? 'gold' : undefined}>{record.isCharged ? 'Charged' : 'Free'}</Tag>
            {units !== 1 && <Tag color="blue">{units}x</Tag>}
            {unmanagedIds.has(record.propertyId) && <Tag>No longer managed</Tag>}
            {record.parkingFee ? <span className="due-meta">Parking ${record.parkingFee.toFixed(2)}</span> : null}
          </div>
          {record.notes && (
            <details className="record-details" onDoubleClick={event => event.stopPropagation()}>
              <summary>Notes</summary>
              <div className="record-notes">{record.notes}</div>
              <Button size="small" icon={<CopyOutlined />} onClick={() => copyNotes(record)}>复制检查记录</Button>
            </details>
          )}
        </div>
        <div onDoubleClick={event => event.stopPropagation()}>
          <Dropdown menu={menu} trigger={['click']} placement="bottomRight">
            <Button type="text" icon={<MoreOutlined />} aria-label={`More actions for ${street}`} />
          </Dropdown>
        </div>
      </div>
    );
  };

  const isSearching = searchText.trim() !== '';
  const days = groupByDay(displayRecords.slice(0, shownCount));

  return (
    <div>
      {modalHolder}
      <div className="page-toolbar">
        <IndTitle>History</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchHistoryTasks} />
          <Button icon={<FilePdfOutlined />} type="primary" onClick={exportReport} disabled={loading || isSearching || records.length === 0}>Work report</Button>
        </div>
      </div>

      <div className="list-filters">
        <RangePicker
          value={dateRange}
          onChange={dates => { if (dates?.[0] && dates[1]) setDateRange([dates[0], dates[1]]); }}
          allowClear={false}
          disabled={isSearching}
          format="D MMM YYYY"
          inputReadOnly
          classNames={{ popup: { root: 'history-range-popup' } }}
          presets={[
            { label: 'This week', value: [dayjs().isoWeekday(1).startOf('day'), dayjs().isoWeekday(7).endOf('day')] },
            { label: 'This + last week', value: [dayjs().subtract(1, 'week').isoWeekday(1).startOf('day'), dayjs().isoWeekday(7).endOf('day')] },
            { label: 'Prev two weeks', value: [dayjs().subtract(2, 'week').isoWeekday(1).startOf('day'), dayjs().subtract(1, 'week').isoWeekday(7).endOf('day')] },
          ]}
        />
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search all dates by address"
          aria-label="Search all dates by address"
          value={searchText}
          onChange={event => { setSearchText(event.target.value); setShownCount(RECORDS_SHOWN); }}
        />
        {isSearching && (
          <span className="list-count" role="status">
            {searchLoading ? 'Searching...' : searchFailed ? 'Search failed' : `${searchResults.length} records from all dates`}
          </span>
        )}
      </div>

      {loadFailed && <LoadFailed what="history" onRetry={fetchHistoryTasks} loading={loading} />}

      {!isSearching && !loadFailed && (
        <div className="history-summary">
          <span><strong>{records.length}</strong> {records.length === 1 ? 'inspection' : 'inspections'}</span>
          <span><strong>{stats.workUnits}</strong> work units</span>
          <Tooltip title={stats.holidays.length > 0
            ? stats.holidays.map(h => <div key={h.date}>{dayjs(h.date).format('ddd D MMM')} – {h.name}</div>)
            : 'Mon–Fri, no NZ public holidays'}
          >
            <span tabIndex={0}>
              <strong>{stats.workdays}</strong> work {stats.workdays === 1 ? 'day' : 'days'}
              {stats.holidays.length > 0 && ` (${stats.holidays.length} public ${stats.holidays.length === 1 ? 'holiday' : 'holidays'} left out)`}
            </span>
          </Tooltip>
          <span>
            <strong>${stats.totalParking.toFixed(2)}</strong> parking
            {stats.totalParking > 0 && <> · <a href={EXTERNAL_LINKS.parkingReceipts} target="_blank" rel="noreferrer">receipts</a></>}
          </span>
          {countByType.length > 0 && (
            <span className="history-types">{countByType.map(({ name, count }) => `${name} ${count}`).join(' · ')}</span>
          )}
        </div>
      )}

      <Spin spinning={loading || searchLoading}>
        {days.length === 0 && !loading && !searchLoading && !loadFailed && !searchFailed && <Empty description="No records" />}
        {days.map(day => (
          <section className="history-day" key={day.key}>
            <h2>{dayjs(day.key).format(dayjs(day.key).isSame(dayjs(), 'year') ? 'ddd D MMM' : 'ddd D MMM YYYY')}</h2>
            {day.records.map(renderRecord)}
          </section>
        ))}
        {displayRecords.length > shownCount && (
          <Button type="link" onClick={() => setShownCount(count => count + RECORDS_SHOWN)}>
            Show more ({displayRecords.length - shownCount} left)
          </Button>
        )}
      </Spin>

      {editing && (
        <RecordEditModal
          record={editing}
          properties={properties}
          types={types}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
};

export default HistoryPage;
