import React from 'react';
import { Button, Dropdown, Tag } from 'antd';
import type { MenuProps } from 'antd';
import {
  CalendarOutlined, CheckOutlined, CopyOutlined, DeleteOutlined, EditOutlined, EnvironmentOutlined, MailOutlined, MoreOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { CombinedTask, TaskTypeConfig } from '../../types/api';
import { formatTime, splitAddress } from './agenda';
import { tagStyle } from './taskUi';

export interface TaskActions {
  onOpen: (task: CombinedTask) => void;
  onComplete: (task: CombinedTask) => void;
  onCopy: (task: CombinedTask) => void;
  onEmail: (task: CombinedTask) => void;
  onDelete: (task: CombinedTask) => void;
}

interface TaskRowProps extends TaskActions {
  task: CombinedTask;
  /** Later tasks keep Done in the menu, so it is not pressed by accident. */
  kind: 'wrapUp' | 'today' | 'later' | 'unscheduled';
  type?: TaskTypeConfig;
}

export const TaskRow: React.FC<TaskRowProps> = ({ task, kind, type, ...actions }) => {
  const navigate = useNavigate();
  const { street, area } = splitAddress(task.propertyAddress);
  const time = task.scheduledAt ? dayjs(task.scheduledAt) : null;
  const needsTime = kind === 'unscheduled';
  const showDone = kind === 'wrapUp' || kind === 'today';

  const menu: MenuProps = {
    items: [
      ...(showDone ? [] : [{ key: 'done', icon: <CheckOutlined />, label: 'Done' }]),
      ...(kind === 'wrapUp' ? [{ key: 'reschedule', icon: <CalendarOutlined />, label: 'Reschedule' }] : []),
      ...(task.propertyId != null ? [{ key: 'email', icon: <MailOutlined />, label: 'Email tenant' }] : []),
      ...(task.propertyAddress ? [{
        key: 'map',
        icon: <EnvironmentOutlined />,
        label: (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(task.propertyAddress)}`}
            target="_blank"
            rel="noreferrer"
          >
            Open in Maps
          </a>
        ),
      }] : []),
      { key: 'copy', icon: <CopyOutlined />, label: 'Copy date and address' },
      { type: 'divider' as const },
      { key: 'delete', icon: <DeleteOutlined />, label: 'Delete', danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'done') actions.onComplete(task);
      else if (key === 'reschedule') actions.onOpen(task);
      else if (key === 'email') actions.onEmail(task);
      else if (key === 'copy') actions.onCopy(task);
      else if (key === 'delete') actions.onDelete(task);
    },
  };

  return (
    <div className={`task-row task-row-${kind}`} onClick={() => actions.onOpen(task)}>
      {kind !== 'unscheduled' && (
        <div className="task-time">
          {kind === 'wrapUp' && <span className="task-time-day">{time?.format('D MMM')}</span>}
          {formatTime(task.scheduledAt)}
        </div>
      )}
      <div className="task-main">
        <button type="button" className="task-address">
          <span className="task-street">{street}</span>
          {area && <span className="task-area">{area}</span>}
        </button>
        <div className="task-tags">
          {type && <Tag color={type.color} style={tagStyle}>{type.name}</Tag>}
          <Tag color={task.isBillable ? 'gold' : undefined} style={tagStyle}>{task.isBillable ? 'Charged' : 'Free'}</Tag>
        </div>
        {task.notes && <div className="task-notes">{task.notes}</div>}
      </div>
      {/* Menus and dialogs opened from here must not also open the task. */}
      {(needsTime || showDone) && (
        <div className="task-actions" onClick={event => event.stopPropagation()}>
          {needsTime && <Button onClick={() => actions.onOpen(task)}>Set time</Button>}
          {kind === 'wrapUp' && (
            <Button icon={<EditOutlined />} onClick={() => navigate(`/inspect?task=${task.id}`)}>Report</Button>
          )}
          {showDone && (
            <Button type={kind === 'today' ? 'primary' : 'default'} icon={<CheckOutlined />} onClick={() => actions.onComplete(task)}>
              Done
            </Button>
          )}
        </div>
      )}
      <div className="task-menu" onClick={event => event.stopPropagation()}>
        <Dropdown menu={menu} trigger={['click']} placement="bottomRight">
          <Button type="text" icon={<MoreOutlined />} aria-label={`More actions for ${street}`} />
        </Dropdown>
      </div>
    </div>
  );
};
