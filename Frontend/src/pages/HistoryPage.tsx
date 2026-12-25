import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Table, DatePicker, Button, Space, Spin, Empty, Tag, Select, InputNumber, Tooltip, message, Input, Popconfirm } from 'antd';
import { ReloadOutlined, FilePdfOutlined, SaveOutlined, CloseOutlined, SearchOutlined, CloseCircleOutlined, CopyOutlined, DeleteOutlined, FileTextOutlined } from '@ant-design/icons';
import api from '../api';
import dayjs, { Dayjs } from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
dayjs.extend(isoWeek);
import { API_ENDPOINTS, EXTERNAL_LINKS } from '../config/api';
import { copyText } from '../utils/copyText';
import { getInspectionRecord } from '../utils/inspectionRecordNotes';
import { handleApiError } from '../utils/errorHandler';
import type { InspectionRecordDto, Property } from '../types/api';
import { DateTimePicker } from '../components/DateTimePicker';
import { IndTitle } from '../components/shared';
import { LoadFailed } from '../components/LoadFailed';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import { countNzWorkingDays, getNzHolidaysInRange } from '../utils/nzWorkingDays';

const { RangePicker } = DatePicker;

const PARKING_RECEIPTS_URL = EXTERNAL_LINKS.parkingReceipts;

const tagStyle: React.CSSProperties = { fontSize: '12px', letterSpacing: '0.2px' };

interface EditState {
  propertyId: number;
  executionDate: Dayjs;
  type: number;
  isCharged: boolean;
  workUnits: number;
  parkingFee: number | null;
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const getDefaultWorkUnits = (type: number): number =>
  type === 0 || type === 1 ? 2 : 1;

const getRecordWorkUnits = (record: InspectionRecordDto): number =>
  record.workUnits ?? getDefaultWorkUnits(record.type);

const StatCard: React.FC<{ label: string; value: React.ReactNode; sub?: React.ReactNode }> = ({ label, value, sub }) => (
  <div style={{
    flex: 1,
    minWidth: 130,
    background: '#FFFFFF',
    border: '1px solid #E9E9E7',
    borderRadius: 6,
    padding: '12px 16px',
  }}>
    <div style={{ fontSize: '11px', color: '#55534e', letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: 500, marginBottom: 6 }}>{label}</div>
    <div style={{ fontSize: '24px', fontWeight: 700, color: '#37352F', lineHeight: 1 }}>{value}</div>
    {sub && <div style={{ fontSize: '12px', color: '#787774', marginTop: 5 }}>{sub}</div>}
  </div>
);

const HistoryPage: React.FC = () => {
  const { getType, types } = useInspectionTypes();
  const [records,    setRecords]    = useState<InspectionRecordDto[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving,     setSaving]     = useState(false);
  const historyRequestRef = useRef(0);
  const [editingId,  setEditingId]  = useState<number | null>(null);
  const [editState,  setEditState]  = useState<EditState | null>(null);
  const editChangedRef = useRef(false);
  const [dateRange,  setDateRange]  = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(13, 'day'),
    dayjs(),
  ]);
  const [searchText,    setSearchText]    = useState('');
  const [searchResults, setSearchResults] = useState<InspectionRecordDto[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchFailed,  setSearchFailed]  = useState(false);

  const typeOptions = useMemo(
    () => types.map(t => ({ value: t.id, label: t.name })),
    [types]
  );

  const displayRecords = searchText.trim() ? searchResults : records;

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

  // ── Summary stats ─────────────────────────────────────────────
  const stats = useMemo(() => {
    const [start, end] = dateRange;
    const workdays = countNzWorkingDays(start, end);
    const holidays = getNzHolidaysInRange(start, end);
    const workUnits = records.reduce((sum, r) => sum + getRecordWorkUnits(r), 0);
    const totalParking = records.reduce((sum, r) => sum + (r.parkingFee ?? 0), 0);
    return { workdays, holidays, workUnits, totalParking };
  }, [dateRange, records]);

  // ── Inline edit ───────────────────────────────────────────────
  const startEdit = useCallback((record: InspectionRecordDto) => {
    if (saving) return;
    if (editChangedRef.current) {
      message.info('Save or cancel the record you are editing first');
      return;
    }
    setEditingId(record.id);
    setEditState({
      propertyId:    record.propertyId,
      executionDate: dayjs(record.executionDate),
      type:          record.type,
      isCharged:     record.isCharged,
      workUnits:     getRecordWorkUnits(record),
      parkingFee:    record.parkingFee ?? null,
    });
  }, [saving]);

  const changeEdit = (patch: Partial<EditState>) => {
    editChangedRef.current = true;
    setEditState(s => s ? { ...s, ...patch } : s);
  };

  const cancelEdit = useCallback(() => {
    editChangedRef.current = false;
    setEditingId(null);
    setEditState(null);
  }, []);

  const saveEdit = useCallback(async (record: InspectionRecordDto) => {
    if (!editState) return;
    setSaving(true);
    try {
      await api.put(`${API_ENDPOINTS.inspectionRecords}/${record.id}`, {
        propertyId:    editState.propertyId,
        executionDate: editState.executionDate.toISOString(),
        type:          editState.type,
        isCharged:     editState.isCharged,
        workUnits:     editState.workUnits,
        parkingFee:    editState.parkingFee ?? null,
      });
      const updateRecord = (r: InspectionRecordDto): InspectionRecordDto =>
        r.id === record.id
          ? {
              ...r,
              propertyId: editState.propertyId,
              propertyAddress: properties.find(p => p.id === editState.propertyId)?.address ?? r.propertyAddress,
              executionDate: editState.executionDate.toISOString(),
              type:          editState.type as InspectionRecordDto['type'],
              isCharged:     editState.isCharged,
              workUnits:     editState.workUnits,
              parkingFee:    editState.parkingFee ?? undefined,
            }
          : r;
      setSearchResults(prev => prev.map(updateRecord).filter(r => (r.propertyAddress ?? '').toLowerCase().includes(searchText.trim().toLowerCase())));
      message.success('Record updated');
      cancelEdit();
      // A new date can move the record into or out of the selected range, which the totals and work report follow.
      await fetchHistoryTasks();
    } catch (error) {
      handleApiError(error, 'Failed to update record');
    } finally {
      setSaving(false);
    }
  }, [editState, cancelEdit, properties, searchText, fetchHistoryTasks]);

  const deleteRecord = async (record: InspectionRecordDto) => {
    try {
      await api.delete(`${API_ENDPOINTS.inspectionRecords}/${record.id}`);
      setRecords(prev => prev.filter(r => r.id !== record.id));
      setSearchResults(prev => prev.filter(r => r.id !== record.id));
      if (editingId === record.id) cancelEdit();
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

  // ── Table columns ─────────────────────────────────────────────
  const columns = [
    {
      title: 'Date',
      key: 'date',
      width: 170,
      render: (_: unknown, record: InspectionRecordDto) => {
        const isEditing = editingId === record.id;
        return isEditing ? (
          <DateTimePicker
            value={editState!.executionDate}
            onChange={(v) => v && changeEdit({ executionDate: v })}
            format="YYYY-MM-DD HH:mm"
            size="small"
            style={{ width: 155 }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span style={{ color: '#2383E2', fontSize: '13px', fontWeight: 500, letterSpacing: '0.2px' }}>
            {dayjs(record.executionDate).format('YYYY-MM-DD HH:mm')}
          </span>
        );
      },
    },
    {
      title: 'Address',
      key: 'address',
      ellipsis: { showTitle: false },
      render: (_: unknown, record: InspectionRecordDto) => editingId === record.id ? (
        <Select showSearch optionFilterProp="label" size="small" style={{ width: '100%' }}
          value={editState!.propertyId}
          options={properties.map(p => ({ value: p.id, label: p.address }))}
          onChange={value => changeEdit({ propertyId: value })}
          onClick={e => e.stopPropagation()} />
      ) : (
        <Tooltip title={record.propertyAddress}>
          <span style={{ color: '#37352F', fontWeight: 600, fontSize: '14px' }}>{record.propertyAddress || '-'}</span>
        </Tooltip>
      ),
    },
    {
      title: 'Type',
      key: 'type',
      width: 130,
      render: (_: unknown, record: InspectionRecordDto) => {
        const isEditing = editingId === record.id;
        if (isEditing) {
          return (
            <Select
              value={editState!.type}
              onChange={(v) => changeEdit({ type: v })}
              options={typeOptions}
              size="small"
              style={{ width: 110 }}
              onClick={(e) => e.stopPropagation()}
            />
          );
        }
        const cfg = getType(record.type);
        return cfg
          ? <Tag color={cfg.color} style={tagStyle}>{cfg.name}</Tag>
          : <span style={{ color: '#E03E3E', fontSize: '12px' }}>{String(record.type)}</span>;
      },
    },
    {
      title: 'Charged',
      key: 'charge',
      width: 110,
      render: (_: unknown, record: InspectionRecordDto) => {
        const isEditing = editingId === record.id;
        if (isEditing) {
          return (
            <Select
              value={editState!.isCharged}
              onChange={(v) => changeEdit({ isCharged: v })}
              options={[{ value: true, label: 'Charged' }, { value: false, label: 'Free' }]}
              size="small"
              style={{ width: 90 }}
              onClick={(e) => e.stopPropagation()}
            />
          );
        }
        return (
          <Tag color={record.isCharged ? 'gold' : 'green'} style={tagStyle}>
            {record.isCharged ? 'Charged' : 'Free'}
          </Tag>
        );
      },
    },
    {
      title: 'Units',
      key: 'workUnits',
      width: 95,
      render: (_: unknown, record: InspectionRecordDto) => {
        const isEditing = editingId === record.id;
        if (isEditing) {
          return (
            <Select
              value={editState!.workUnits}
              onChange={(v) => changeEdit({ workUnits: v })}
              options={[{ value: 1, label: '1x' }, { value: 2, label: '2x' }]}
              size="small"
              style={{ width: 70 }}
              onClick={(e) => e.stopPropagation()}
            />
          );
        }
        return <Tag color={getRecordWorkUnits(record) === 2 ? 'blue' : 'default'} style={tagStyle}>{getRecordWorkUnits(record)}x</Tag>;
      },
    },
    {
      title: 'Parking',
      key: 'parking',
      width: 110,
      render: (_: unknown, record: InspectionRecordDto) => {
        const isEditing = editingId === record.id;
        if (isEditing) {
          return (
            <InputNumber
              value={editState!.parkingFee}
              onChange={(v) => changeEdit({ parkingFee: v })}
              min={0}
              precision={2}
              prefix="$"
              placeholder="0.00"
              size="small"
              style={{ width: 90 }}
              onClick={(e) => e.stopPropagation()}
            />
          );
        }
        return record.parkingFee != null && record.parkingFee > 0
          ? <span style={{ color: '#37352F', fontSize: '13px', fontWeight: 500 }}>${record.parkingFee.toFixed(2)}</span>
          : <span style={{ color: '#ACABA9', fontSize: '13px' }}>—</span>;
      },
    },
    {
      title: '',
      key: 'actions',
      width: 100,
      render: (_: unknown, record: InspectionRecordDto) => {
        const isEditing = editingId === record.id;
        if (isEditing) {
          return (
            <Space size={4} onClick={(e) => e.stopPropagation()}>
              <Button size="small" type="primary" icon={<SaveOutlined />} loading={saving} onClick={() => saveEdit(record)} aria-label="Save record" />
              <Button size="small" icon={<CloseOutlined />} onClick={cancelEdit} aria-label="Cancel edit" />
            </Space>
          );
        }
        return (
          <Space size={4} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
            <Tooltip title="Copy">
              <Button
                size="small"
                icon={<CopyOutlined />}
                aria-label="Copy record"
                onClick={(e) => {
                  e.stopPropagation();
                  const formatted = `${dayjs(record.executionDate).format('DMMMYYYY')}:${record.propertyAddress ?? ''}`;
                  copyText(formatted);
                }}
              />
            </Tooltip>
            <Popconfirm title="Delete this record?" description="This cannot be undone."
              onConfirm={() => deleteRecord(record)} okText="Delete" cancelText="Cancel" okButtonProps={{ danger: true }}>
              <Button size="small" danger icon={<DeleteOutlined />} aria-label="Delete record" />
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  // ── PDF export ────────────────────────────────────────────────
  const handleExportPdf = () => {
    const [start, end] = dateRange;
    const periodLabel = `${start.format('D MMM YYYY')} – ${end.format('D MMM YYYY')}`;
    const generatedAt = dayjs().format('D MMM YYYY, HH:mm');

    const typeName = (id: number) => {
      const cfg = types.find(t => t.id === id);
      return cfg ? cfg.name : String(id);
    };

    const countByType: Record<string, number> = {};
    let totalParking = 0;
    for (const r of records) {
      const name = typeName(r.type);
      countByType[name] = (countByType[name] ?? 0) + 1;
      if (r.parkingFee) totalParking += r.parkingFee;
    }

    const { workdays, holidays, workUnits } = stats;
    const workDaysSub = holidays.length > 0
      ? `Mon–Fri, excl. ${holidays.map(h => `${h.name} (${dayjs(h.date).format('D MMM')})`).join(', ')}`
      : 'Mon–Fri, no NZ public holidays';

    const rows = records
      .slice()
      .sort((a, b) => dayjs(a.executionDate).valueOf() - dayjs(b.executionDate).valueOf())
      .map((r, i) => `
        <tr>
          <td class="num">${i + 1}</td>
          <td class="mono">${dayjs(r.executionDate).format('DD MMM YYYY')}</td>
          <td class="mono dim">${dayjs(r.executionDate).format('HH:mm')}</td>
          <td>${escapeHtml(r.propertyAddress ?? '-')}</td>
          <td class="center">${escapeHtml(typeName(r.type))}</td>
          <td class="center">${r.isCharged ? 'Charged' : 'Free'}</td>
          <td class="center">${getRecordWorkUnits(r)}x</td>
          <td class="center">${r.parkingFee != null && r.parkingFee > 0 ? '$' + r.parkingFee.toFixed(2) : '—'}</td>
        </tr>`)
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Work Report – ${periodLabel}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #000; background: #fff; padding: 32px 40px; }
    h1 { font-size: 16px; font-weight: bold; margin-bottom: 2px; }
    .meta { font-size: 11px; color: #444; margin-bottom: 20px; }

    /* Summary boxes */
    .summary-grid { display: flex; gap: 16px; margin-bottom: 24px; }
    .stat-box { flex: 1; border: 1px solid #ccc; border-radius: 4px; padding: 10px 14px; }
    .stat-label { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: #666; margin-bottom: 4px; }
    .stat-value { font-size: 20px; font-weight: bold; }
    .stat-sub { font-size: 9px; color: #888; margin-top: 2px; }

    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th { font-size: 10px; font-weight: bold; text-align: left; padding: 5px 8px;
         border-top: 2px solid #000; border-bottom: 1px solid #000; }
    td { padding: 5px 8px; border-bottom: 1px solid #ccc; font-size: 11px; vertical-align: top; }
    .num { width: 28px; text-align: right; color: #666; }
    .center { text-align: center; }
    .mono { font-family: monospace; }
    .dim { color: #666; }

    .receipts { margin-bottom: 16px; font-size: 10px; color: #555; padding: 7px 10px; border: 1px solid #ccc; border-left: 3px solid #555; border-radius: 2px; }
    .footer { margin-top: 24px; font-size: 10px; color: #888; border-top: 1px solid #ccc; padding-top: 8px; }
    @media print { @page { size: A4; margin: 15mm; } }
  </style>
</head>
<body>
  <h1>Work Report</h1>
  <div class="meta">Period: ${periodLabel} &nbsp;&nbsp; Generated: ${generatedAt}</div>

  ${totalParking > 0 ? `<div class="receipts">Parking receipts (Google Drive): <a href="${PARKING_RECEIPTS_URL}">${PARKING_RECEIPTS_URL}</a></div>` : ''}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${records.length}</div>
      <div class="stat-sub">Work units: ${workUnits} · ${Object.entries(countByType).map(([n, c]) => `${escapeHtml(n)}: ${c}`).join(' · ')}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${workdays} ${workdays === 1 ? 'day' : 'days'}</div>
      <div class="stat-sub">${workDaysSub}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Parking Fees</div>
      <div class="stat-value">${totalParking > 0 ? '$' + totalParking.toFixed(2) : '—'}</div>
      <div class="stat-sub">${totalParking > 0 ? 'Receipts in Google Drive' : 'No parking charges'}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="num">#</th>
        <th>Date</th>
        <th>Time</th>
        <th>Property Address</th>
        <th class="center">Type</th>
        <th class="center">Charge</th>
        <th class="center">Units</th>
        <th class="center">Parking</th>
      </tr>
    </thead>
    <tbody>
      ${rows || '<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${periodLabel} &nbsp;|&nbsp; Inspections: ${records.length} &nbsp;|&nbsp; Work units: ${workUnits} &nbsp;|&nbsp; Work days: ${workdays}${totalParking > 0 ? ` &nbsp;|&nbsp; Parking: $${totalParking.toFixed(2)}` : ''}</div>
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      message.error('The browser blocked the report window — allow pop-ups for this site and try again');
      return;
    }
    win.document.write(html);
    win.document.close();
  };

  return (
    <div>
      {/* ── Toolbar ── */}
      <div className="page-toolbar" style={{ marginBottom: 12 }}>
        <IndTitle>History</IndTitle>
        <Space className="page-toolbar-actions" size={4} wrap>
          <RangePicker
            value={dateRange}
            onChange={(dates) => { if (dates?.[0] && dates[1]) setDateRange([dates[0], dates[1]]); }}
            allowClear={false}
            size="small"
            presets={[
              { label: 'This week',       value: [dayjs().isoWeekday(1).startOf('day'), dayjs().isoWeekday(7).endOf('day')] },
              { label: 'This + last week', value: [dayjs().subtract(1, 'week').isoWeekday(1).startOf('day'), dayjs().isoWeekday(7).endOf('day')] },
              { label: 'Prev two weeks',  value: [dayjs().subtract(2, 'week').isoWeekday(1).startOf('day'), dayjs().subtract(1, 'week').isoWeekday(7).endOf('day')] },
            ]}
          />
          <Button icon={<ReloadOutlined />} size="small" onClick={fetchHistoryTasks} loading={loading}>Refresh</Button>
          <Button icon={<FilePdfOutlined />} size="small" type="primary" onClick={handleExportPdf} disabled={loading || records.length === 0}>Export PDF</Button>
        </Space>
      </div>

      {loadFailed && <LoadFailed what="history" onRetry={fetchHistoryTasks} loading={loading} />}

      {/* ── Summary stats ── */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <StatCard
          label="Inspections"
          value={records.length}
          sub={
            `Work units: ${stats.workUnits}${
              types
                .map(t => {
                  const count = records.filter(r => r.type === t.id).length;
                  return count > 0 ? ` · ${t.name}: ${count}` : null;
                })
                .filter(Boolean)
                .join('') || ''
            }`
          }
        />
        <StatCard
          label="Work Days"
          value={`${stats.workdays} ${stats.workdays === 1 ? 'day' : 'days'}`}
          sub={
            stats.holidays.length > 0
              ? (
                <Tooltip title={stats.holidays.map(h => <div key={h.date}>{dayjs(h.date).format('ddd D MMM')} – {h.name}</div>)}>
                  <span>Mon–Fri, excl. {stats.holidays.length} NZ public {stats.holidays.length === 1 ? 'holiday' : 'holidays'}</span>
                </Tooltip>
              )
              : 'Mon–Fri, no NZ public holidays'
          }
        />
        <StatCard
          label="Parking Fees"
          value={stats.totalParking > 0 ? `$${stats.totalParking.toFixed(2)}` : '—'}
          sub={
            stats.totalParking > 0
              ? <a href={PARKING_RECEIPTS_URL} target="_blank" rel="noreferrer" style={{ color: '#2383E2', fontSize: '12px' }}>View receipts ↗</a>
              : 'No parking this period'
          }
        />
      </div>

      {/* ── Search bar ── */}
      <div className="responsive-search">
        <Input
          prefix={<SearchOutlined style={{ color: '#ACABA9', fontSize: 14 }} />}
          suffix={
            searchText
              ? <CloseCircleOutlined
                  style={{ color: '#ACABA9', fontSize: 13, cursor: 'pointer' }}
                  onClick={() => setSearchText('')}
                />
              : null
          }
          placeholder="Search by address..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          allowClear={false}
        />
        {searchText && (
          <span className="responsive-search-meta">
            {searchLoading ? 'Searching...' : searchFailed ? 'Search failed' : `${searchResults.length} records found`}
          </span>
        )}
      </div>

      {/* ── Table ── */}
      <Spin spinning={loading || searchLoading}>
        <Table
          className="responsive-table"
          size="small"
          dataSource={displayRecords}
          columns={columns}
          rowKey="id"
          scroll={{ x: 890 }}
          expandable={{
            rowExpandable: record => Boolean(record.notes),
            columnWidth: 50,
            expandIcon: ({ expanded, expandable, onExpand, record }) => expandable ? (
              <Button
                size="small"
                type="text"
                icon={<FileTextOutlined style={{ color: expanded ? '#2383E2' : '#787774' }} />}
                aria-label={expanded ? 'Hide inspection notes' : 'Show inspection notes'}
                aria-expanded={expanded}
                onClick={e => onExpand(record, e)}
                onDoubleClick={e => e.stopPropagation()}
              />
            ) : null,
            expandedRowRender: record => (
              <div className="history-notes">
                <div className="record-notes">{record.notes}</div>
                <Button size="small" icon={<CopyOutlined />} onClick={() => copyNotes(record)}>复制检查记录</Button>
              </div>
            ),
          }}
          onRow={(record) => ({
            onDoubleClick: () => {
              if (editingId !== record.id) startEdit(record);
            },
            style: {
              cursor: 'pointer',
              background: editingId === record.id ? 'rgba(35, 131, 226, 0.05)' : undefined,
              borderLeft: editingId === record.id ? '3px solid #2383E2' : '3px solid transparent',
            },
          })}
          pagination={{
            pageSize: 30,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => <span style={{ color: '#787774', fontSize: '13px' }}>{total} records</span>,
          }}
          locale={{
            emptyText: <Empty description={<span style={{ color: '#ACABA9', fontSize: '13px' }}>No records</span>} />,
          }}
        />
      </Spin>
    </div>
  );
};

export default HistoryPage;
