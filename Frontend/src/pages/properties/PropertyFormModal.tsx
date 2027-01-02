import React, { useState } from 'react';
import { Button, Form, Input, Modal, Popconfirm, Select, Switch, message } from 'antd';
import api, { isAxiosError } from '../../api';
import { modalStyles } from '../../components/modalStyles';
import { API_ENDPOINTS } from '../../config/api';
import type { CombinedTask, Property } from '../../types/api';
import { normalizeBillingPolicy } from '../../utils/billingPolicy';
import { handleApiError } from '../../utils/errorHandler';
import { sayNoChanges } from '../../utils/sayNoChanges';
import { bySchedule } from '../../utils/taskOrder';
import { DeactivatePropertyModal } from './DeactivatePropertyModal';

interface PropertyFormModalProps {
  /** The property to edit; null adds a new one. */
  property: Property | null;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: (id: number) => void;
}

/** Adds, edits or deletes a property. Mount it only while it is open. */
export const PropertyFormModal: React.FC<PropertyFormModalProps> = ({ property, onClose, onSaved, onDeleted }) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  // Open tasks of the property being set inactive, shown before anything is saved.
  const [deactivationTasks, setDeactivationTasks] = useState<CombinedTask[] | null>(null);

  const saveProperty = async (tasksToDelete: CombinedTask[] = []) => {
    const values = form.getFieldsValue();
    if (property) {
      await api.put(`${API_ENDPOINTS.properties}/${property.id}`, { ...values, id: property.id });
      const results = await Promise.allSettled(
        tasksToDelete.map(task => api.delete(`${API_ENDPOINTS.inspectionTasks}/${task.id}`)),
      );
      const failed = results.filter(result =>
        // Already gone counts as deleted.
        result.status === 'rejected' && !(isAxiosError(result.reason) && result.reason.response?.status === 404)).length;
      if (failed > 0) {
        message.warning(`Property updated, but ${failed} of ${tasksToDelete.length} tasks could not be deleted. They are still listed on the property page.`, 8);
      } else {
        message.success(tasksToDelete.length > 0 ? `Property updated, ${tasksToDelete.length} open tasks deleted` : 'Property updated');
      }
    } else {
      await api.post(API_ENDPOINTS.properties, values);
      message.success('Property added');
    }
    onSaved();
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      if (property && !form.isFieldsTouched()) {
        sayNoChanges();
        onClose();
        return;
      }
      setSubmitting(true);
      if (property && property.isActive !== false && values.isActive === false) {
        const res = await api.get<CombinedTask[]>(API_ENDPOINTS.inspectionTasks, { params: { includeInactive: true } });
        const openTasks = res.data.filter(task => task.propertyId === property.id).sort(bySchedule);
        if (openTasks.length > 0) {
          setDeactivationTasks(openTasks);
          return;
        }
      }
      await saveProperty();
    } catch (error) {
      if (isAxiosError(error)) handleApiError(error, property ? 'Update failed' : 'Add failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (deleteTasks: boolean) => {
    setSubmitting(true);
    try {
      await saveProperty(deleteTasks ? deactivationTasks ?? [] : []);
    } catch (error) {
      handleApiError(error, 'Update failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.delete(`${API_ENDPOINTS.properties}/${id}`);
      message.success('Property deleted');
      onDeleted(id);
    } catch (error) {
      handleApiError(error, 'Delete failed');
    }
  };

  return (
    <>
      <Modal
        title={property ? 'Edit Property' : 'New Property'}
        open
        onCancel={onClose}
        styles={modalStyles}
        footer={
          <div className="modal-footer">
            {property && (
              <Popconfirm title="Delete this property?" description="This cannot be undone." onConfirm={() => handleDelete(property.id)} okText="Delete" cancelText="Cancel" okButtonProps={{ danger: true }}>
                <Button danger type="text" className="modal-footer-start">Delete</Button>
              </Popconfirm>
            )}
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" onClick={handleOk} loading={submitting}>{property ? 'Save' : 'Add'}</Button>
          </div>
        }
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={property
            ? { ...property, billingPolicy: normalizeBillingPolicy(property.billingPolicy) }
            : { address: '', propertyCondition: '', ownerName: '', isActive: true, billingPolicy: 'ThreeMonthToggle' }}
        >
          <Form.Item name="address" label="Address" rules={[{ required: true, message: 'Address is required' }, { min: 5, message: 'At least 5 characters' }, { max: 200, message: 'Max 200 characters' }]}>
            <Input placeholder="Enter property address..." showCount maxLength={200} />
          </Form.Item>
          <Form.Item name="propertyCondition" label="Property Condition">
            <Input.TextArea placeholder="Enter property condition..." autoSize={{ minRows: 3, maxRows: 8 }} />
          </Form.Item>
          <Form.Item name="ownerName" label="Owner" rules={[{ max: 300, message: 'Max 300 characters' }]}>
            <Input placeholder="Owner name" maxLength={300} />
          </Form.Item>
          <Form.Item name="isActive" label="Status" valuePropName="checked">
            <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
          </Form.Item>
          <Form.Item name="billingPolicy" label="Billing Policy" extra="Properties with the same owner share this policy. New or transferred properties inherit the owner's policy." rules={[{ required: true, message: 'Select a billing policy' }]}>
            <Select options={[{ value: 'SixMonthFree', label: '6-Month Free' }, { value: 'ThreeMonthToggle', label: '3-Month Toggle' }]} />
          </Form.Item>
        </Form>
      </Modal>

      <DeactivatePropertyModal
        address={property?.address ?? ''}
        tasks={deactivationTasks}
        submitting={submitting}
        onCancel={() => setDeactivationTasks(null)}
        onConfirm={handleDeactivate}
      />
    </>
  );
};
