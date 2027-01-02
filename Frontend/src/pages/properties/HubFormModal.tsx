import React, { useRef, useState } from 'react';
import { Button, Form, Input, InputNumber, Modal, Select, message } from 'antd';
import { isAxiosError } from '../../api';
import { DateTimePicker } from '../../components/DateTimePicker';
import { modalStyles } from '../../components/modalStyles';
import { handleApiError } from '../../utils/errorHandler';
import { changedFields, conflictingFields, toFormValues } from './hubFields';
import type { HubField, HubValue } from './hubFields';

interface HubFormModalProps<K extends string> {
  title: string;
  fields: HubField<K>[];
  /** The saved values, or what a new record starts with. */
  saved: Partial<Record<K, HubValue>>;
  isNew?: boolean;
  /** Reads an existing record again before saving, because the form can stay open for hours. */
  loadLatest?: () => Promise<Partial<Record<K, HubValue>> & { updatedAt: string | null } | undefined>;
  note?: React.ReactNode;
  /**
   * Gets only the changed fields; for a new record, every field that is filled in. Pass expectedUpdatedAt on
   * to the server, which refuses changes made between the check here and saving.
   */
  onSave: (changes: Partial<Record<K, HubValue>>, expectedUpdatedAt?: string | null) => Promise<unknown>;
  onClose: () => void;
  onSaved: () => void;
}

const renderInput = ({ kind, max, options, clearable }: HubField) => {
  switch (kind) {
    case 'area': return <Input.TextArea autoSize={{ minRows: 2, maxRows: 10 }} />;
    case 'number': return <InputNumber min={0} max={1000} precision={0} style={{ width: '100%' }} />;
    case 'money': return <InputNumber min={0} max={99999999} precision={2} prefix="$" inputMode="decimal" style={{ width: '100%' }} />;
    case 'day': return <DateTimePicker showTime={false} format={['D MMM YYYY', 'D/M/YYYY', 'YYYY-MM-DD']} style={{ width: '100%' }} />;
    case 'select': return <Select options={options} allowClear={clearable} showSearch={clearable ? { optionFilterProp: 'label' } : false} />;
    default: return <Input maxLength={max} />;
  }
};

// When a request fails at once, as it does offline, a spinner shown without delay can stay on the button.
const SHOW_BUSY_AFTER = { delay: 200 };

/** Edits one record. It stays open with everything typed when saving fails. Mount it only while it is open. */
export function HubFormModal<K extends string>({
  title, fields, saved, isNew = false, loadLatest, note, onSave, onClose, onSaved,
}: HubFormModalProps<K>) {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  // The button still takes clicks until it shows that it is busy, and a second one would add a second record.
  const isSaving = useRef(false);

  const handleOk = async () => {
    if (isSaving.current) return;
    isSaving.current = true;
    try {
      const values = await form.validateFields();
      const changes = changedFields(fields, isNew ? {} : saved, values);
      if (!isNew && Object.keys(changes).length === 0) { onClose(); return; }
      setSubmitting(true);
      const latest = await loadLatest?.();
      const conflicts = latest ? conflictingFields(fields, saved, changes, latest) : [];
      if (conflicts.length > 0) {
        message.error(`Not saved. Someone else changed: ${conflicts.join(', ')}. Copy your text, close this window, refresh the page and edit again`, 8);
        return;
      }
      await onSave(changes, latest?.updatedAt);
      message.success('Saved');
      onSaved();
    } catch (error) {
      // Otherwise it is the form, which marks the field itself.
      if (isAxiosError(error)) handleApiError(error, 'Not saved. Check the connection and try again.');
    } finally {
      isSaving.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={title}
      open
      onCancel={onClose}
      // A tap next to the window must not throw away what was typed.
      maskClosable={false}
      styles={modalStyles}
      footer={
        <div className="modal-footer">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" onClick={handleOk} loading={submitting && SHOW_BUSY_AFTER}>{isNew ? 'Add' : 'Save'}</Button>
        </div>
      }
    >
      {note && <p className="hub-form-note">{note}</p>}
      <Form form={form} layout="vertical" initialValues={toFormValues(fields, saved)} className="hub-form">
        {fields.map(field => (
          <Form.Item
            key={field.name}
            name={field.name as string}
            label={field.label}
            extra={field.extra}
            className={field.kind === 'text' || field.kind === 'area' || field.clearable ? 'hub-form-wide' : undefined}
            rules={field.required ? [{ required: true, whitespace: true, message: `${field.label} is required` }] : undefined}
          >
            {renderInput(field)}
          </Form.Item>
        ))}
      </Form>
    </Modal>
  );
}
