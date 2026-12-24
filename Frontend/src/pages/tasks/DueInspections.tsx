import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Collapse, Space, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import api from '../../api';
import { API_ENDPOINTS } from '../../config/api';
import { LoadFailed } from '../../components/LoadFailed';
import type { CombinedTask, DueInspection } from '../../types/api';
import { dueStatus, summarizeDue } from '../../utils/dueInspections';
import { tagStyle } from './taskUi';

const WITHIN_DAYS = 30;

const formatDate = (date: string) => dayjs(date).format('D MMM YYYY');

interface DueInspectionsProps {
  /** Open tasks; the list reloads when they change, because a planned property is not listed. */
  tasks: CombinedTask[];
  onAddTask: (propertyId: number) => void;
}

export const DueInspections: React.FC<DueInspectionsProps> = ({ tasks, onAddTask }) => {
  const [items, setItems] = useState<DueInspection[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const res = await api.get<DueInspection[]>(API_ENDPOINTS.dueInspections, { params: { withinDays: WITHIN_DAYS } });
      if (requestId !== requestRef.current) return;
      setItems(res.data);
      setLoadFailed(false);
    } catch {
      if (requestId === requestRef.current) setLoadFailed(true);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, tasks]);

  if (loadFailed) return <LoadFailed what="inspections due" onRetry={load} loading={loading} />;
  if (!items) return null;

  const summary = summarizeDue(items);

  return (
    <Collapse
      size="small"
      style={{ marginBottom: 8, background: '#FFFFFF' }}
      items={[{
        key: 'due',
        label: (
          <Space size={[8, 4]} wrap>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#37352F' }}>Due for inspection, not scheduled</span>
            {summary.overdue > 0 && <Tag color="error" style={tagStyle}>{summary.overdue} overdue</Tag>}
            {summary.dueSoon > 0 && <Tag color="gold" style={tagStyle}>{summary.dueSoon} in {WITHIN_DAYS} days</Tag>}
            {summary.noHistory > 0 && <Tag style={tagStyle}>{summary.noHistory} no history</Tag>}
            {items.length === 0 && <Tag color="green" style={tagStyle}>All planned</Tag>}
          </Space>
        ),
        children: items.length === 0 ? (
          <span style={{ color: '#787774', fontSize: 13 }}>
            No property is due in the next {WITHIN_DAYS} days without a task.
          </span>
        ) : (
          <div className="due-list">
            {items.map(item => {
              const status = dueStatus(item);
              return (
                <div className="due-row" key={item.propertyId}>
                  <div className="due-main">
                    <Link to={`/properties/${item.propertyId}`} style={{ fontWeight: 600 }}>{item.address}</Link>
                    <div className="due-meta">
                      {item.lastInspectionDate
                        ? `Last ${formatDate(item.lastInspectionDate)} · ${item.cycleMonths}-month cycle · due ${formatDate(item.dueDate!)}`
                        : `No routine or move-in inspection recorded · ${item.cycleMonths}-month cycle`}
                    </div>
                  </div>
                  <Space size={6} wrap>
                    {item.movedOutDate && <Tag style={tagStyle}>Moved out {formatDate(item.movedOutDate)}</Tag>}
                    <Tag color={status.color} style={tagStyle}>{status.label}</Tag>
                    <Button
                      size="small"
                      icon={<PlusOutlined />}
                      aria-label={`Add task for ${item.address}`}
                      onClick={() => onAddTask(item.propertyId)}
                    >
                      Add Task
                    </Button>
                  </Space>
                </div>
              );
            })}
          </div>
        ),
      }]}
    />
  );
};
