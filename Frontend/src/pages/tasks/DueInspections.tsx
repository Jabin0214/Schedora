import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Input, Segmented, Tag } from 'antd';
import { MailOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import api from '../../api';
import { API_ENDPOINTS } from '../../config/api';
import { LoadFailed } from '../../components/LoadFailed';
import type { CombinedTask, DueInspection } from '../../types/api';
import { dueStatus, groupByBuilding, summarizeDue } from '../../utils/dueInspections';
import { splitAddress, splitUnit } from '../../utils/address';
import { formatTime, sameBuildingVisits } from './agenda';
import { tagStyle } from './taskUi';

const WITHIN_DAYS = 30;
const BUILDINGS_SHOWN = 8;
const UNITS_SHOWN = 3;

type Filter = 'all' | 'overdue' | 'soon' | 'none';

const matches = (item: DueInspection, filter: Filter) =>
  filter === 'all'
  || (filter === 'none' && item.daysUntilDue == null)
  || (filter === 'overdue' && item.daysUntilDue != null && item.daysUntilDue < 0)
  || (filter === 'soon' && item.daysUntilDue != null && item.daysUntilDue >= 0);

const formatDate = (date: string) => dayjs(date).format(dayjs(date).isSame(dayjs(), 'year') ? 'D MMM' : 'D MMM YYYY');

interface DueInspectionsProps {
  /** Open tasks; the list reloads when they change, because a planned property is not listed. */
  tasks: CombinedTask[];
  onAddTask: (propertyId: number) => void;
  onEmail: (item: DueInspection) => void;
  onCount: (count: number) => void;
}

export const DueInspections: React.FC<DueInspectionsProps> = ({ tasks, onAddTask, onEmail, onCount }) => {
  const [items, setItems] = useState<DueInspection[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [openBuildings, setOpenBuildings] = useState<string[]>([]);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const res = await api.get<DueInspection[]>(API_ENDPOINTS.dueInspections, { params: { withinDays: WITHIN_DAYS } });
      if (requestId !== requestRef.current) return;
      setItems(res.data);
      onCount(res.data.length);
      setLoadFailed(false);
    } catch {
      if (requestId === requestRef.current) setLoadFailed(true);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [onCount]);

  useEffect(() => {
    load();
  }, [load, tasks]);

  if (loadFailed) return <LoadFailed what="inspections due" onRetry={load} loading={loading} />;
  if (!items) return null;

  const summary = summarizeDue(items);

  const query = search.trim().toLowerCase();
  const groups = groupByBuilding(items.filter(item =>
    matches(item, filter) && item.address.toLowerCase().includes(query)));
  const shown = showAll || query ? groups : groups.slice(0, BUILDINGS_SHOWN);

  const renderVisit = (address: string) => {
    const visit = sameBuildingVisits(tasks, address)[0];
    return visit && (
      <div className="due-visit">
        Already visiting this building {dayjs(visit.scheduledAt).format('ddd D MMM')}, {formatTime(visit.scheduledAt)}
      </div>
    );
  };

  const renderItem = (item: DueInspection, inBuilding: boolean) => {
    const status = dueStatus(item);
    const { street, area } = splitAddress(item.address);
    const { unit } = splitUnit(item.address);
    return (
      <div className="due-row" key={item.propertyId}>
        <div className="due-main">
          <Link to={`/properties/${item.propertyId}`} className="due-address">
            {inBuilding && unit ? `Unit ${unit}` : street}
          </Link>
          {!inBuilding && area && <span className="task-area">{area}</span>}
          <div className="due-meta">
            <span className={`due-status due-status-${status.color ?? 'none'}`}>{status.label}</span>
            {item.lastInspectionDate && ` · last ${formatDate(item.lastInspectionDate)}`}
            {` · ${item.cycleMonths}-month cycle`}
          </div>
          {!inBuilding && renderVisit(item.address)}
          {item.movedOutDate && <Tag style={tagStyle}>Moved out {formatDate(item.movedOutDate)}</Tag>}
        </div>
        <div className="task-actions">
          <Button type="text" icon={<MailOutlined />} aria-label={`Email tenant of ${street}`} onClick={() => onEmail(item)} />
          <Button icon={<PlusOutlined />} aria-label={`Add task for ${street}`} onClick={() => onAddTask(item.propertyId)}>Task</Button>
        </div>
      </div>
    );
  };

  return (
    <section className="tasks-block" aria-label="Due for inspection">
      <div className="tasks-block-head">
        <h2>Due for inspection</h2>
        <span className="tasks-count">{items.length}</span>
        <span className="tasks-block-hint">no task yet</span>
      </div>
      {items.length === 0 ? (
        <div className="tasks-empty">No property is due in the next {WITHIN_DAYS} days without a task.</div>
      ) : (
        <>
          <Input
            allowClear
            className="due-search"
            prefix={<SearchOutlined />}
            placeholder="Find an address"
            aria-label="Find an address that is due"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          <Segmented<Filter>
            className="due-filter"
            value={filter}
            onChange={value => { setFilter(value); setShowAll(false); }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'overdue', label: `Overdue ${summary.overdue}` },
              { value: 'soon', label: `${WITHIN_DAYS} days ${summary.dueSoon}` },
              { value: 'none', label: `No history ${summary.noHistory}` },
            ]}
          />
          {groups.length === 0 && <div className="tasks-empty">{query ? 'No due property matches' : 'None'}</div>}
          {shown.map(group => group.items.length === 1 ? renderItem(group.items[0], false) : (
            <div className="due-building" key={group.building}>
              <div className="due-building-name">{group.building}<span>{group.items.length} units</span></div>
              {renderVisit(group.items[0].address)}
              {(query || openBuildings.includes(group.building) ? group.items : group.items.slice(0, UNITS_SHOWN))
                .map(item => renderItem(item, true))}
              {group.items.length > UNITS_SHOWN && !query && !openBuildings.includes(group.building) && (
                <Button type="link" onClick={() => setOpenBuildings(open => [...open, group.building])}>
                  {group.items.length - UNITS_SHOWN} more in this building
                </Button>
              )}
            </div>
          ))}
          {groups.length > shown.length && (
            <Button type="link" onClick={() => setShowAll(true)}>
              Show {groups.length - shown.length} more {groups.length - shown.length === 1 ? 'address' : 'addresses'}
            </Button>
          )}
        </>
      )}
    </section>
  );
};
