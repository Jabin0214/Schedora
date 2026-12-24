import React from 'react';
import { Button, Modal, Tag } from 'antd';
import dayjs from 'dayjs';
import { modalStyles } from '../../components/modalStyles';
import { useInspectionTypes } from '../../hooks/useInspectionTypes';
import type { CombinedTask } from '../../types/api';

interface DeactivatePropertyModalProps {
  address: string;
  tasks: CombinedTask[] | null;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (deleteTasks: boolean) => void;
}

/** Asks what to do with the open tasks before a property is set inactive. */
export const DeactivatePropertyModal: React.FC<DeactivatePropertyModalProps> = ({
  address, tasks, submitting, onCancel, onConfirm,
}) => {
  const { getType } = useInspectionTypes();
  const count = tasks?.length ?? 0;
  const noun = count === 1 ? 'task' : 'tasks';

  return (
    <Modal
      title={`${address} still has ${count} open ${noun}`}
      open={tasks !== null}
      onCancel={submitting ? undefined : onCancel}
      styles={modalStyles}
      footer={
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={onCancel} disabled={submitting}>Cancel</Button>
          <Button onClick={() => onConfirm(false)} disabled={submitting}>Set inactive, keep {noun}</Button>
          <Button danger type="primary" onClick={() => onConfirm(true)} loading={submitting}>
            Set inactive, delete {count} {noun}
          </Button>
        </div>
      }
    >
      <p style={{ marginTop: 0 }}>
        Tasks of an inactive property are hidden from Tasks, Inspect and Calendar here, but stay in Google Calendar.
        Deleting them also removes them from Google Calendar. This cannot be undone.
      </p>
      <div className="property-simple-list" style={{ maxHeight: 260, overflowY: 'auto' }}>
        {tasks?.map(task => {
          const type = task.type != null ? getType(task.type) : undefined;
          return (
            <div className="property-simple-row" key={task.id}>
              <div className="property-simple-main">
                {task.scheduledAt ? dayjs(task.scheduledAt).format('YYYY-MM-DD HH:mm') : 'Unscheduled'}
              </div>
              <div className="property-simple-meta">
                {type && <Tag color={type.color}>{type.name}</Tag>}
                {task.notes && <span>{task.notes}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
};
