import React, { useState } from 'react';
import {
  Button, Modal, Form, Input, Select, Space, Tag,
  Popconfirm, Spin, message,
} from 'antd';
import { PlusOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons';
import api, { isAxiosError } from '../api';
import { API_ENDPOINTS } from '../config/api';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import type { AiInspectionExtraRequirements, TaskTypeConfig } from '../types/api';
import { IndTitle } from '../components/shared';
import { LoadFailed } from '../components/LoadFailed';
import { modalStyles } from '../components/modalStyles';

const COLOR_OPTIONS = [
  'cyan', 'blue', 'geekblue', 'purple', 'magenta',
  'gold', 'orange', 'volcano', 'red',
  'green', 'lime', 'default',
];

const ModalTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontSize: '15px', fontWeight: 600, color: '#37352F' }}>
    {children}
  </span>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.5px', textTransform: 'uppercase', color: '#787774', marginBottom: 10 }}>
    {children}
  </div>
);

// ── AI extra requirements section ───────────────────────────
const AiExtraRequirementsSection: React.FC = () => {
  const [text, setText] = useState('');
  const [savedText, setSavedText] = useState('');
  const [loading, setLoading] = useState(true);
  // Saving after a failed load would overwrite the stored text with an empty box.
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadText = async () => {
    setLoading(true);
    try {
      const res = await api.get<AiInspectionExtraRequirements>(
        `${API_ENDPOINTS.settings}/ai-inspection-extra-requirements`,
      );
      setText(res.data.text);
      setSavedText(res.data.text);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadText();
  }, []);

  const saveText = async () => {
    try {
      setSaving(true);
      await api.put(`${API_ENDPOINTS.settings}/ai-inspection-extra-requirements`, { text });
      setSavedText(text);
      message.success('附加要求已保存');
    } catch (err) {
      if (isAxiosError(err)) {
        message.error(err.response?.data?.message ?? '附加要求保存失败');
      }
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = text !== savedText;

  return (
    <>
      <div className="config-section-header">
        <SectionTitle>AI 附加要求</SectionTitle>
        <Space size={8}>
          <Button size="small" onClick={() => setText(savedText)} disabled={!hasChanges || saving}>
            Reset
          </Button>
          <Button size="small" type="primary" onClick={saveText} loading={saving} disabled={!hasChanges || loading || loadFailed}>
            Save
          </Button>
        </Space>
      </div>

      {loadFailed && <LoadFailed what="AI 附加要求" onRetry={loadText} loading={loading} />}

      <Spin spinning={loading}>
        <div style={{ border: '1px solid #E9E9E7', borderTop: '2px solid #2383E2', borderRadius: 6, background: '#FFFFFF', padding: 12 }}>
          <div style={{ color: '#787774', fontSize: 13, marginBottom: 8 }}>
            这里写的要求会加在内置规则后面，保存后对 Inspect 页的「AI 记录」和「AI 润色」生效。留空则只用内置规则。
          </div>
          <Input.TextArea
            value={text}
            onChange={e => setText(e.target.value)}
            autoSize={{ minRows: 5, maxRows: 20 }}
            maxLength={4000}
            disabled={loadFailed}
            aria-label="AI 附加要求"
            placeholder="例如：发给房客的内容用更口语的英文，每段不超过三句"
            showCount
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: 12,
              lineHeight: 1.6,
            }}
          />
        </div>
      </Spin>
    </>
  );
};

// ── Task Types section ────────────────────────────────────────
const TaskTypesSection: React.FC = () => {
  const { types, loading, loadFailed, refresh } = useInspectionTypes();
  const [submitting, setSubmitting] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<TaskTypeConfig | null>(null);
  const [form] = Form.useForm();

  const openAdd = () => {
    setEditingType(null);
    form.resetFields();
    form.setFieldsValue({ color: 'cyan' });
    setIsModalOpen(true);
  };

  const openEdit = (t: TaskTypeConfig) => {
    setEditingType(t);
    form.setFieldsValue({ name: t.name, color: t.color });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingType(null);
    form.resetFields();
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      if (editingType) {
        await api.put(`${API_ENDPOINTS.taskTypes}/${editingType.id}`, {
          name: values.name,
          color: values.color,
          displayOrder: editingType.displayOrder,
        });
        message.success('Type updated');
      } else {
        await api.post(API_ENDPOINTS.taskTypes, {
          name: values.name,
          color: values.color,
        });
        message.success('Type created');
      }
      closeModal();
      refresh();
    } catch (err) {
      if (isAxiosError(err)) {
        message.error(err.response?.data?.message ?? (editingType ? 'Update failed' : 'Create failed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (t: TaskTypeConfig) => {
    try {
      await api.delete(`${API_ENDPOINTS.taskTypes}/${t.id}`);
      message.success('Type deleted');
      refresh();
    } catch (err) {
      if (isAxiosError(err)) {
        message.error(err.response?.data?.message ?? 'Delete failed');
      }
    }
  };

  return (
    <>
      <div className="config-section-header">
        <SectionTitle>Task Types</SectionTitle>
        <Button size="small" type="primary" icon={<PlusOutlined />} onClick={openAdd}>
          Add Type
        </Button>
      </div>

      {loadFailed && <LoadFailed what="task types" onRetry={refresh} loading={loading} />}

      <Spin spinning={loading}>
        <div style={{ border: '1px solid #E9E9E7', borderTop: '2px solid #2383E2', borderRadius: 6, background: '#FFFFFF' }}>
          <div className="config-row config-row-header" style={{ fontSize: '11px', color: '#787774', fontWeight: 500, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            <div>ID</div>
            <div>Name</div>
            <div>Color</div>
            <div>Actions</div>
          </div>

          {types.length === 0 && !loading && !loadFailed && (
            <div style={{ padding: '24px 16px', textAlign: 'center', color: '#ACABA9', fontSize: '13px' }}>
              No types
            </div>
          )}

          {types.map(t => (
            <div
              key={t.id}
              className="config-row"
              onMouseEnter={e => (e.currentTarget.style.background = '#EBEBEA')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ color: '#787774', fontSize: '13px' }}>{t.id}</span>
              <span style={{ fontWeight: 600, color: '#37352F', fontSize: '14px' }}>{t.name}</span>
              <div>
                <Tag color={t.color} style={{ fontSize: '12px' }}>{t.color}</Tag>
              </div>
              <Space size={4}>
                <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(t)} aria-label="Edit type" />
                <Popconfirm
                  title={`Delete "${t.name}"?`}
                  description="Types in use by existing tasks cannot be deleted."
                  onConfirm={() => handleDelete(t)}
                  okText="Delete"
                  cancelText="Cancel"
                >
                  <Button danger size="small" icon={<DeleteOutlined />} aria-label="Delete type" />
                </Popconfirm>
              </Space>
            </div>
          ))}
        </div>
      </Spin>

      <Modal
        title={<ModalTitle>{editingType ? 'Edit Type' : 'New Type'}</ModalTitle>}
        open={isModalOpen}
        onOk={handleOk}
        onCancel={closeModal}
        confirmLoading={submitting}
        okText={editingType ? 'Save' : 'Add'}
        cancelText="Cancel"
        destroyOnHidden
        width={400}
        styles={modalStyles}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Name is required' }, { max: 50, message: 'Max 50 characters' }]}>
            <Input placeholder="e.g. Pre-sale Inspection" maxLength={50} showCount />
          </Form.Item>
          <Form.Item name="color" label="Color" rules={[{ required: true }]}>
            <Select>
              {COLOR_OPTIONS.map(c => (
                <Select.Option key={c} value={c}>
                  <Tag color={c} style={{ fontSize: '12px', marginRight: 6 }}>{c}</Tag>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

// ── Config page ───────────────────────────────────────────────
const ConfigPage: React.FC = () => (
  <div>
    <div style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #E9E9E7' }}>
      <IndTitle>Config</IndTitle>
    </div>

    <section style={{ marginBottom: 32 }}>
      <TaskTypesSection />
    </section>

    <section style={{ marginBottom: 32 }}>
      <AiExtraRequirementsSection />
    </section>
  </div>
);

export default ConfigPage;
