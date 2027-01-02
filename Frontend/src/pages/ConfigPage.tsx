import React, { useState } from 'react';
import {
  Button, Modal, Form, Input, Select, Space, Tag,
  Popconfirm, Spin, message,
} from 'antd';
import { PlusOutlined, DeleteOutlined, DownloadOutlined, EditOutlined, UploadOutlined } from '@ant-design/icons';
import api, { isAxiosError } from '../api';
import { propertyHub } from '../api/propertyHub';
import { API_ENDPOINTS } from '../config/api';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import type { AiInspectionExtraRequirements, TaskTypeConfig } from '../types/api';
import { IndTitle } from '../components/shared';
import { sayNoChanges } from '../utils/sayNoChanges';
import { LoadFailed } from '../components/LoadFailed';
import { modalStyles } from '../components/modalStyles';
import { handleApiError } from '../utils/errorHandler';
import { ImportPropertyHubModal } from './config/ImportPropertyHubModal';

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
  <h2 className="config-title">{children}</h2>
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
          <Button onClick={() => setText(savedText)} disabled={!hasChanges || saving}>
            Reset
          </Button>
          <Button type="primary" onClick={saveText} loading={saving} disabled={!hasChanges || loading || loadFailed}>
            Save
          </Button>
        </Space>
      </div>

      {loadFailed && <LoadFailed what="AI 附加要求" onRetry={loadText} loading={loading} />}

      <Spin spinning={loading}>
        <div style={{ border: '1px solid #E9E9E7', borderRadius: 6, padding: '12px 12px 32px' }}>
          <div style={{ color: '#787774', fontSize: 13, marginBottom: 8 }}>
            这里写的要求会加在内置规则后面，保存后对 Inspect 页的两个 AI 按钮（「只写检查记录」和「记录 + 租客 + 房东」）生效。留空则只用内置规则。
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
      if (editingType && values.name === editingType.name && values.color === editingType.color) {
        sayNoChanges();
        closeModal();
        return;
      }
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
        <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
          Add Type
        </Button>
      </div>

      {loadFailed && <LoadFailed what="task types" onRetry={refresh} loading={loading} />}

      <Spin spinning={loading}>
        <div style={{ border: '1px solid #E9E9E7', borderRadius: 6 }}>
          {types.length === 0 && !loading && !loadFailed && (
            <div style={{ padding: '24px 16px', textAlign: 'center', color: '#ACABA9', fontSize: '13px' }}>
              No types
            </div>
          )}

          {types.map(t => (
            <div key={t.id} className="config-row">
              <Tag color={t.color}>{t.name}</Tag>
              <Space size={4}>
                <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(t)} aria-label="Edit type" />
                <Popconfirm
                  title={`Delete "${t.name}"?`}
                  description="Types in use by existing tasks cannot be deleted."
                  onConfirm={() => handleDelete(t)}
                  okText="Delete"
                  cancelText="Cancel"
                >
                  <Button type="text" icon={<DeleteOutlined />} aria-label="Delete type" />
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

// ── Import section ───────────────────────────────────────────
const ImportSection: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const exportFile = async () => {
    setExporting(true);
    try {
      const { text, name, leftOut } = await propertyHub.exportFile();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      link.download = name;
      link.click();
      // Not at once: the browser may still be reading it.
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      if (leftOut > 0) message.warning(`Entries that an import could not place, left out: ${leftOut}. They are listed with the reason at the end of the file.`, 8);
    } catch (error) {
      handleApiError(error, 'The export failed. Try again.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="config-section-header">
        <SectionTitle>Property data</SectionTitle>
        <Space size={8}>
          <Button icon={<DownloadOutlined />} onClick={exportFile} disabled={exporting}>Export</Button>
          <Button icon={<UploadOutlined />} onClick={() => setOpen(true)}>Import file</Button>
        </Space>
      </div>
      <p className="hub-form-note">Adds buildings, room details and tenancies from a prepared JSON file. It fills in what is empty. What is saved is only replaced where you tick it. Export gives all of it in the same format; the file holds tenant names, so keep it private.</p>
      {open && <ImportPropertyHubModal onClose={() => setOpen(false)} />}
    </>
  );
};

// ── Config page ───────────────────────────────────────────────
const ConfigPage: React.FC = () => (
  <div className="config-page">
    <div className="page-toolbar">
      <IndTitle>Config</IndTitle>
    </div>

    <section style={{ marginBottom: 32 }}>
      <TaskTypesSection />
    </section>

    <section style={{ marginBottom: 32 }}>
      <AiExtraRequirementsSection />
    </section>

    <section style={{ marginBottom: 32 }}>
      <ImportSection />
    </section>
  </div>
);

export default ConfigPage;
