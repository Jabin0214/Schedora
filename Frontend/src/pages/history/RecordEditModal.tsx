import React, { useState } from 'react';
import { Form, InputNumber, Modal, Segmented, Select, message } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import api from '../../api';
import { DateTimePicker } from '../../components/DateTimePicker';
import { modalStyles } from '../../components/modalStyles';
import { API_ENDPOINTS } from '../../config/api';
import type { InspectionRecordDto, Property, TaskTypeConfig } from '../../types/api';
import { handleApiError } from '../../utils/errorHandler';
import { sayNoChanges } from '../../utils/sayNoChanges';
import { getRecordWorkUnits } from './workReport';

interface FormValues {
  propertyId: number;
  executionDate: Dayjs;
  type: InspectionRecordDto['type'];
  isCharged: boolean;
  workUnits: number;
  parkingFee?: number | null;
}

interface RecordEditModalProps {
  record: InspectionRecordDto;
  properties: Property[];
  types: TaskTypeConfig[];
  onClose: () => void;
  onSaved: (record: InspectionRecordDto) => void;
}

export const RecordEditModal: React.FC<RecordEditModalProps> = ({ record, properties, types, onClose, onSaved }) => {
  const [form] = Form.useForm<FormValues>();
  const [saving, setSaving] = useState(false);

  const save = async (values: FormValues) => {
    if (!form.isFieldsTouched()) {
      sayNoChanges();
      onClose();
      return;
    }
    setSaving(true);
    const changes = {
      propertyId: values.propertyId,
      executionDate: values.executionDate.toISOString(),
      type: values.type,
      isCharged: values.isCharged,
      workUnits: values.workUnits,
    };
    try {
      await api.put(`${API_ENDPOINTS.inspectionRecords}/${record.id}`, { ...changes, parkingFee: values.parkingFee ?? null });
      message.success('Record updated');
      onSaved({
        ...record,
        ...changes,
        propertyAddress: properties.find(p => p.id === values.propertyId)?.address ?? record.propertyAddress,
        parkingFee: values.parkingFee ?? undefined,
      });
    } catch (error) {
      handleApiError(error, 'Failed to update record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Edit Record"
      open
      onCancel={onClose}
      onOk={form.submit}
      okText="Save"
      cancelText="Cancel"
      confirmLoading={saving}
      styles={modalStyles}
    >
      <Form<FormValues>
        form={form}
        layout="vertical"
        onFinish={save}
        initialValues={{
          propertyId: record.propertyId,
          executionDate: dayjs(record.executionDate),
          type: record.type,
          isCharged: record.isCharged,
          workUnits: getRecordWorkUnits(record),
          parkingFee: record.parkingFee,
        }}
      >
        <Form.Item name="propertyId" label="Property" rules={[{ required: true }]}>
          <Select
            showSearch
            optionFilterProp="label"
            options={properties.map(p => ({ value: p.id, label: p.address }))}
          />
        </Form.Item>
        <Form.Item name="executionDate" label="Date and time" rules={[{ required: true, message: 'Select a date' }]}>
          <DateTimePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="type" label="Type" rules={[{ required: true }]}>
          <Select options={types.map(t => ({ value: t.id, label: t.name }))} />
        </Form.Item>
        <div className="record-edit-pair">
          <Form.Item name="isCharged" label="Billing">
            <Segmented options={[{ value: true, label: 'Charged' }, { value: false, label: 'Free' }]} />
          </Form.Item>
          <Form.Item name="workUnits" label="Work units">
            <Segmented options={[{ value: 1, label: '1x' }, { value: 2, label: '2x' }]} />
          </Form.Item>
        </div>
        <Form.Item name="parkingFee" label="Parking fee">
          <InputNumber min={0} precision={2} prefix="$" placeholder="0.00" style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
};
