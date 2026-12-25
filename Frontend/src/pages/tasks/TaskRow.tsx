import React from 'react';
import { Button, Dropdown, Tag } from 'antd';
import type { MenuProps } from 'antd';
import {
  CalendarOutlined, CheckOutlined, ClockCircleOutlined, CopyOutlined, DeleteOutlined, EditOutlined, EnvironmentOutlined, MailOutlined, MoreOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { CombinedTask, TaskTypeConfig } from '../../types/api';
import { splitAddress } from '../../utils/address';
import { buildDirectionsLink } from '../../utils/tenantPhone';
import { formatTime } from './agenda';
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
  /** The visit to go to next today. */
  isNext?: boolean;
}

export const TaskRow: React.FC<TaskRowProps> = ({ task, kind, type, isNext, ...actions }) => {
  const navigate = useNavigate();
  const { street, area } = splitAddress(task.propertyAddress);
  const time = task.scheduledAt ? dayjs(task.scheduledAt) : null;
  const needsTime = kind === 'unscheduled';
  const waitUntil = needsTime && task.waitUntil ? dayjs(task.waitUntil) : null;
  const isWaiting = !!waitUntil?.isAfter(dayjs(), 'day');
  const showDone = kind === 'wrapUp' || kind === 'today';
  // Midnight is "no time yet", so such a visit has not started.
  const hasStarted = kind === 'wrapUp'
    || (kind === 'today' && formatTime(task.scheduledAt) !== 'Time TBC' && time!.isBefore(dayjs()));
  const mapLink = task.propertyAddress && buildDirectionsLink(task.propertyAddress);

  const menu: MenuProps = {
    items: [
      ...(showDone ? [] : [{ key: 'done', icon: <CheckOutlined />, label: 'Done' }]),
      ...(kind === 'wrapUp' ? [{ key: 'reschedule', icon: <CalendarOutlined />, label: 'Reschedule' }] : []),
      ...(needsTime ? [{ key: 'wait', icon: <ClockCircleOutlined />, label: waitUntil ? 'Change wait date' : 'Wait until…' }] : []),
      ...(task.propertyId != null ? [{ key: 'email', icon: <MailOutlined />, label: 'Email tenant' }] : []),
      ...(mapLink ? [{
        key: 'map',
        icon: <EnvironmentOutlined />,
        label: (
          <a href={mapLink} target="_blank" rel="noreferrer">Directions</a>
        ),
      }] : []),
      { key: 'copy', icon: <CopyOutlined />, label: 'Copy date and address' },
      { type: 'divider' as const },
      { key: 'delete', icon: <DeleteOutlined />, label: 'Delete', danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'done') actions.onComplete(task);
      else if (key === 'reschedule' || key === 'wait') actions.onOpen(task);
      else if (key === 'email') actions.onEmail(task);
      else if (key === 'copy') actions.onCopy(task);
      else if (key === 'delete') actions.onDelete(task);
    },
  };

  return (
    <div className={`task-row task-row-${kind}${isNext ? ' task-row-next' : ''}`} onClick={() => actions.onOpen(task)}>
      {kind !== 'unscheduled' && (
        <div className="task-time">
          {kind === 'wrapUp' && <span className="task-time-day">{time?.format('D MMM')}</span>}
          {formatTime(task.scheduledAt)}
          {isNext && <span className="task-next">Next</span>}
        </div>
      )}
      <div className="task-main">
        <div className="task-line">
          <button type="button" className="task-address">
            <span className="task-street">{street}</span>
            {area && <span className="task-area">{area}</span>}
          </button>
          <span className="task-tags">
            {type && <Tag color={type.color} style={tagStyle}>{type.name}</Tag>}
            <Tag color={task.isBillable ? 'gold' : undefined} style={tagStyle}>{task.isBillable ? 'Charged' : 'Free'}</Tag>
          </span>
        </div>
        {waitUntil && (
          <div className={isWaiting ? 'task-wait' : 'task-wait task-wait-ready'}>
            {isWaiting ? 'Arrange from' : 'Ready to arrange since'} {waitUntil.format('ddd D MMM')}
          </div>
        )}
        {task.notes && <div className="task-notes">{task.notes}</div>}
      </div>
      {/* Menus and dialogs opened from here must not also open the task. */}
      {(needsTime || showDone) && (
        <div className="task-actions" onClick={event => event.stopPropagation()}>
          {needsTime && <Button onClick={() => actions.onOpen(task)}>Set time</Button>}
          {isNext && mapLink && (
            <Button type="primary" icon={<EnvironmentOutlined />} href={mapLink} target="_blank" rel="noreferrer">Directions</Button>
          )}
          {hasStarted && (
            <Button icon={<EditOutlined />} onClick={() => navigate(`/inspect?task=${task.id}`)}>Report</Button>
          )}
          {showDone && (
            <Button icon={<CheckOutlined />} onClick={() => actions.onComplete(task)}>Done</Button>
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
