import React, { useState } from 'react';
import { Button, Drawer, Form, Input, Modal, Segmented, Select } from 'antd';
import { CheckOutlined, DeleteOutlined, MailOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CombinedTask, InspectionTaskUpdateRequest, Property } from '../../types/api';
import { DateTimePicker } from '../../components/DateTimePicker';
import { DayPlan } from './DayPlan';
import { WaitUntilField } from './WaitUntilField';
import { toUpcomingYear } from '../../utils/typedDate';

interface SelectOption {
  value: number;
  label: string;
}

interface TaskDrawerProps {
  task: CombinedTask;
  /** All open tasks, to show what else is planned that day. */
  tasks: CombinedTask[];
  properties: Property[];
  propertyOptions: SelectOption[];
  typeOptions: SelectOption[];
  /** Resolves to false when saving failed; the typed values then stay on screen. */
  onSave: (task: CombinedTask, data: InspectionTaskUpdateRequest) => Promise<boolean>;
  onClose: () => void;
  onComplete: (task: CombinedTask) => void;
  onEmail: (task: CombinedTask) => void;
  onDelete: (task: CombinedTask) => void;
}

/** Everything about one task in one place. Mount it with the task id as key. */
export const TaskDrawer: React.FC<TaskDrawerProps> = ({
  task, tasks, properties, propertyOptions, typeOptions, onSave, onClose, onComplete, onEmail, onDelete,
}) => {
  const [form] = Form.useForm();
  const [modal, modalHolder] = Modal.useModal();
  const [saving, setSaving] = useState(false);
  const [changed, setChanged] = useState(false);
  const propertyId = Form.useWatch('propertyId', form) ?? task.propertyId;
  const scheduledAt = Form.useWatch('scheduledAt', form);
  const property = properties.find(p => p.id === propertyId);

  const close = () => {
    if (saving) return;
    if (!changed) {
      onClose();
      return;
    }
    modal.confirm({
      title: 'Discard your changes?',
      okText: 'Discard',
      cancelText: 'Keep editing',
      onOk: onClose,
    });
  };

  const save = async () => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return;
    setSaving(true);
    try {
      const saved = await onSave(task, {
        propertyId: values.propertyId,
        type: values.type,
        isBillable: values.isBillable,
        scheduledAt: values.scheduledAt ? values.scheduledAt.toISOString() : undefined,
        waitUntil: values.waitUntil?.format('YYYY-MM-DD') ?? '',
        notes: values.notes || '',
      });
      if (saved) onClose();
    } finally {
      setSaving(false);
    }
  };

  // Moves the day and keeps the time of day.
  const moveTo = (day: dayjs.Dayjs) => {
    const current: dayjs.Dayjs | null = form.getFieldValue('scheduledAt');
    const time = day.hour(current?.hour() ?? 10).minute(current?.minute() ?? 0).startOf('minute');
    const now = dayjs();
    // A time that has passed would put the task under "To wrap up": take the next half hour instead.
    const nextHalfHour = now.startOf('hour').add(now.minute() < 30 ? 30 : 60, 'minute');
    form.setFieldValue('scheduledAt', time.isAfter(now) ? time : nextHalfHour);
    setChanged(true);
  };

  return (
    <Drawer
      open
      title="Edit task"
      size={440}
      onClose={close}
      rootClassName="task-drawer"
      footer={
        <div className="task-drawer-footer">
          <Button danger type="text" icon={<DeleteOutlined />} disabled={saving} onClick={() => onDelete(task)}>Delete</Button>
          <span className="task-drawer-spacer" />
          {/* Done uses the saved task, so changes have to be saved first. */}
          <Button icon={<CheckOutlined />} disabled={changed || saving} onClick={() => onComplete(task)}>Done</Button>
          <Button type="primary" loading={saving} disabled={!changed} onClick={save}>Save</Button>
        </div>
      }
    >
      {modalHolder}
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onValuesChange={() => setChanged(true)}
        initialValues={{
          propertyId: task.propertyId,
          type: task.type,
          isBillable: task.isBillable ?? false,
          scheduledAt: task.scheduledAt ? dayjs(task.scheduledAt) : null,
          waitUntil: task.waitUntil ? dayjs(task.waitUntil) : null,
          notes: task.notes ?? '',
        }}
      >
        <Form.Item label="Time" style={{ marginBottom: 8 }} name="scheduledAt" normalize={value => toUpcomingYear(value)}>
          <DateTimePicker
            showTime={{ format: 'HH:mm', minuteStep: 5 }}
            // The first format is the one shown. It must be one that can be read back, or editing
            // the shown text does nothing; weekday names cannot.
            format={['D MMM YYYY, HH:mm', 'MM-DD HH:mm', 'MM/DD HH:mm', 'MM/DD ha', 'MM/DD h:mma', 'M/D ha', 'M/D HH:mm']}
            placeholder="No time yet"
            style={{ width: '100%' }}
          />
        </Form.Item>
        <div className="task-quick-days">
          <Button size="small" onClick={() => moveTo(dayjs())}>Today</Button>
          <Button size="small" onClick={() => moveTo(dayjs().add(1, 'day'))}>Tomorrow</Button>
          <Button size="small" onClick={() => moveTo(dayjs().add(7, 'day'))}>In a week</Button>
        </div>
        <DayPlan
          tasks={tasks}
          taskId={task.id}
          address={property?.address ?? task.propertyAddress}
          value={scheduledAt}
          onPick={time => { form.setFieldValue('scheduledAt', time); setChanged(true); }}
        />
        {!scheduledAt && <WaitUntilField onPick={day => { form.setFieldValue('waitUntil', day); setChanged(true); }} />}
        <Form.Item name="notes" label="Notes">
          <Input.TextArea autoSize={{ minRows: 3, maxRows: 14 }} placeholder="Keys, parking, what to check" />
        </Form.Item>
        <Form.Item name="propertyId" label="Property" rules={[{ required: true, message: 'Please select a property' }]}>
          <Select showSearch={{ optionFilterProp: 'label' }} options={propertyOptions} />
        </Form.Item>
        <div className="task-tenant">
          <div>
            <div className="task-tenant-label">Tenant</div>
            {property?.tenantContactSummary || 'No contact saved'}
          </div>
          <Button icon={<MailOutlined />} disabled={changed} onClick={() => onEmail(task)}>Email</Button>
        </div>
        <Form.Item name="type" label="Type" rules={[{ required: true, message: 'Select type' }]}>
          <Select options={typeOptions} />
        </Form.Item>
        <Form.Item name="isBillable" label="Charge">
          <Segmented options={[{ value: false, label: 'Free' }, { value: true, label: 'Charged' }]} />
        </Form.Item>
      </Form>
    </Drawer>
  );
};
