import React, { useState } from 'react';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CombinedTask } from '../../types/api';
import './waitUntil.css';

interface WaitingTasksProps {
  /** Soonest first. */
  tasks: CombinedTask[];
  renderRow: (task: CombinedTask) => React.ReactNode;
}

/** Tasks that cannot be arranged yet: one line until it is opened. */
export const WaitingTasks: React.FC<WaitingTasksProps> = ({ tasks, renderRow }) => {
  const [open, setOpen] = useState(false);
  if (tasks.length === 0) return null;

  return (
    <>
      <button type="button" className="waiting-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <DownOutlined /> : <RightOutlined />}
        <span className="waiting-title">Waiting</span>
        <span className="tasks-count">{tasks.length}</span>
        <span className="tasks-block-hint">next {dayjs(tasks[0].waitUntil).format('ddd D MMM')}</span>
      </button>
      {open && tasks.map(renderRow)}
    </>
  );
};
