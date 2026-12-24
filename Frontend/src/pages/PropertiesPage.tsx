import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Table, Button, Modal, Form, Input, Select, Switch,
  message, Popconfirm, Spin, Empty, Space, Tag,
} from 'antd';
import { PlusOutlined, DeleteOutlined, ReloadOutlined, EditOutlined, SearchOutlined, CloseCircleOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import api, { isAxiosError } from '../api';
import { API_ENDPOINTS } from '../config/api';
import { handleApiError } from '../utils/errorHandler';
import { normalizeBillingPolicy } from '../utils/billingPolicy';
import type { Property } from '../types/api';
import { IndTitle } from '../components/shared';
import { LoadFailed } from '../components/LoadFailed';
import { modalStyles } from '../components/modalStyles';

// ── Billing policy tag styles ──────────────────────────────────
const policyTagStyle: React.CSSProperties = { fontSize: '12px', letterSpacing: '0.2px' };

const PropertiesPage: React.FC = () => {
  const [properties,      setProperties]      = useState<Property[]>([]);
  const [loading,         setLoading]         = useState(false);
  const [loadFailed,      setLoadFailed]      = useState(false);
  const [submitting,      setSubmitting]      = useState(false);
  const [isModalOpen,     setIsModalOpen]     = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [searchText,      setSearchText]      = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [form] = Form.useForm();

  const filteredProperties = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return properties.filter(p =>
      (statusFilter === 'all' || (statusFilter === 'active' ? p.isActive !== false : p.isActive === false)) &&
      (!q || p.address.toLowerCase().includes(q) || p.ownerName?.toLowerCase().includes(q)));
  }, [properties, searchText, statusFilter]);

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<Property[]>(API_ENDPOINTS.properties, { params: { includeInactive: true } });
      setProperties(res.data);
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch properties');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  const openEditModal = (property: Property) => {
    setEditingProperty(property);
    form.setFieldsValue({
      ...property,
      billingPolicy: normalizeBillingPolicy(property.billingPolicy),
    });
    setIsModalOpen(true);
  };

  const openAddModal = () => {
    form.resetFields();
    form.setFieldsValue({ address: '', propertyCondition: '', ownerName: '', isActive: true, billingPolicy: 'ThreeMonthToggle' });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProperty(null);
    form.resetFields();
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      if (editingProperty) {
        await api.put(`${API_ENDPOINTS.properties}/${editingProperty.id}`, { ...values, id: editingProperty.id });
        message.success('Property updated');
      } else {
        await api.post(API_ENDPOINTS.properties, values);
        message.success('Property added');
      }
      closeModal();
      fetchProperties();
    } catch (error) {
      if (isAxiosError(error)) handleApiError(error, editingProperty ? 'Update failed' : 'Add failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.delete(`${API_ENDPOINTS.properties}/${id}`);
      message.success('Property deleted');
      setProperties(prev => prev.filter(p => p.id !== id));
    } catch (error) {
      handleApiError(error, 'Delete failed');
    }
  };

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 70,
      render: (id: number) => (
        <span style={{ color: '#787774', fontSize: '13px' }}>#{id}</span>
      ),
    },
    {
      title: 'Address',
      dataIndex: 'address',
      key: 'address',
      ellipsis: { showTitle: false },
      render: (text: string, record: Property) => (
        <Link
          to={`/properties/${record.id}`}
          title={text}
          style={{ color: '#2383E2', fontWeight: 600, fontSize: '14px' }}
        >
          {text}
        </Link>
      ),
    },
    {
      title: 'Owner',
      dataIndex: 'ownerName',
      key: 'ownerName',
      width: 200,
      render: (name: string | null) => name || <span style={{ color: '#787774' }}>—</span>,
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 100,
      render: (active: boolean) => <Tag color={active === false ? 'default' : 'green'}>{active === false ? 'Inactive' : 'Active'}</Tag>,
    },
    {
      title: 'Billing Policy',
      dataIndex: 'billingPolicy',
      key: 'billingPolicy',
      width: 180,
      render: (policy: unknown) => {
        if (normalizeBillingPolicy(policy as Property['billingPolicy']) === 'SixMonthFree')
          return <Tag style={{ ...policyTagStyle, background: 'rgba(15,123,108,0.08)', border: '1px solid rgba(15,123,108,0.3)', color: '#0F7B6C' }}>6-Month Free</Tag>;
        return <Tag style={{ ...policyTagStyle, background: 'rgba(203,145,47,0.08)', border: '1px solid rgba(203,145,47,0.3)', color: '#CB912F' }}>3-Month Toggle</Tag>;
      },
    },
    {
      title: 'Tenant Contacts',
      key: 'tenantContacts',
      width: 180,
      render: (_: unknown, record: Property) => {
        const count = record.tenantContactCount ?? 0;
        if (count === 0) return <Tag>No contacts</Tag>;
        return (
          <span title={record.tenantContactSummary || undefined}>
            <Tag color="blue">{count}</Tag>
            <span style={{ color: '#787774', fontSize: 13 }}>{record.tenantContactSummary}</span>
          </span>
        );
      },
    },
    {
      title: 'Actions',
      key: 'action',
      width: 100,
      fixed: 'right' as const,
      render: (_: unknown, record: Property) => (
        <Space size={4}>
          <Button icon={<EditOutlined />} size="small" onClick={() => openEditModal(record)} title="Edit" aria-label="Edit property" />
          <Popconfirm title="Delete this property?" description="This cannot be undone." onConfirm={() => handleDelete(record.id)} okText="Delete" cancelText="Cancel">
            <Button danger icon={<DeleteOutlined />} size="small" title="Delete" aria-label="Delete property" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      {/* ── Toolbar ── */}
      <div className="page-toolbar">
        <IndTitle>Properties</IndTitle>
        <Space className="page-toolbar-actions" size={4} wrap>
          <Button icon={<ReloadOutlined />} size="small" onClick={fetchProperties} loading={loading}>Refresh</Button>
          <Button type="primary" icon={<PlusOutlined />} size="small" onClick={openAddModal}>Add Property</Button>
        </Space>
      </div>

      {/* ── Search bar ── */}
      <div className="responsive-search">
        <Select
          aria-label="Property status"
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ minWidth: 140 }}
          options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All properties' }]}
        />
        <Input
          prefix={<SearchOutlined style={{ color: '#ACABA9', fontSize: 14 }} />}
          suffix={
            searchText
              ? <CloseCircleOutlined
                  style={{ color: '#ACABA9', fontSize: 13, cursor: 'pointer' }}
                  onClick={() => setSearchText('')}
                />
              : null
          }
          placeholder="Search by address or owner..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          allowClear={false}
        />
        {searchText && (
          <span className="responsive-search-meta">
            {filteredProperties.length} of {properties.length} properties
          </span>
        )}
      </div>

      {loadFailed && <LoadFailed what="properties" onRetry={fetchProperties} loading={loading} />}

      <Spin spinning={loading}>
        <Table
          className="responsive-table"
          dataSource={filteredProperties}
          columns={columns}
          rowKey="id"
          size="small"
          scroll={{ x: 1100 }}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => <span style={{ color: '#787774', fontSize: '13px' }}>{total} records</span>,
          }}
          locale={{
            emptyText: <Empty description={<span style={{ color: '#ACABA9', fontSize: '13px' }}>No properties</span>} />,
          }}
        />
      </Spin>

      {/* ── Add / Edit modal ── */}
      <Modal
        title={<span style={{ fontSize: '15px', fontWeight: 600, color: '#37352F' }}>{editingProperty ? 'Edit Property' : 'New Property'}</span>}
        open={isModalOpen} onOk={handleOk} onCancel={closeModal}
        confirmLoading={submitting} okText={editingProperty ? 'Save' : 'Add'} cancelText="Cancel"
        destroyOnHidden styles={modalStyles}
      >
        <Form form={form} layout="vertical">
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
    </div>
  );
};

export default PropertiesPage;
