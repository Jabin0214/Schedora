import React, { useEffect, useState } from 'react';
import { Button, Form, Input, Modal, Select, Tag, message } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import api from '../../api';
import { propertyHub } from '../../api/propertyHub';
import { LoadFailed } from '../../components/LoadFailed';
import { modalStyles } from '../../components/modalStyles';
import { API_ENDPOINTS } from '../../config/api';
import type { TenantContact } from '../../types/api';
import type { Tenancy } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { sayNoChanges } from '../../utils/sayNoChanges';
import { TENANCY_STATUSES } from '../properties/hubFields';
import { splitTenancies, tenancyPeriod } from '../properties/tenancyText';

interface ContactTenantProps {
  contact: TenantContact;
  onSaved: () => void;
}

interface Values {
  tenancyId?: number | null;
  tenantName?: string | null;
}

const tenancyLabel = (tenancy: Tenancy) => [
  tenancy.subUnit, tenancy.tenantNames ?? 'Tenant not recorded', tenancyPeriod(tenancy),
  tenancy.status !== 'Active' && TENANCY_STATUSES[tenancy.status],
].filter(Boolean).join(' · ');

const ContactTenantModal: React.FC<ContactTenantProps & { onClose: () => void }> = ({ contact, onClose, onSaved }) => {
  const [form] = Form.useForm<Values>();
  const [tenancies, setTenancies] = useState<Tenancy[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchTenancies = async (isOpen = () => true) => {
    setLoadFailed(false);
    try {
      const { current, past } = splitTenancies(await propertyHub.tenancies(contact.propertyId));
      if (isOpen()) setTenancies([...current, ...past]);
    } catch {
      if (isOpen()) setLoadFailed(true);
    }
  };

  useEffect(() => {
    let open = true;
    void fetchTenancies(() => open);
    return () => { open = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact.propertyId]);

  const save = async ({ tenancyId, tenantName }: Values) => {
    if ((tenancyId ?? null) === contact.tenancyId && (tenantName || null) === contact.tenantName) {
      sayNoChanges();
      onClose();
      return;
    }
    setSaving(true);
    try {
      await api.put(`${API_ENDPOINTS.tenantContacts}/${contact.id}/tenant`, { tenancyId: tenancyId ?? null, tenantName: tenantName || null });
      message.success('Saved');
      onClose();
      onSaved();
    } catch (error) {
      handleApiError(error, 'Not saved. Check the connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Whose contact is this?"
      open
      onCancel={onClose}
      onOk={form.submit}
      okText="Save"
      // Without the list, the saved tenancy would be a bare number.
      okButtonProps={{ loading: saving, disabled: !tenancies }}
      maskClosable={false}
      styles={modalStyles}
    >
      <p className="hub-form-note">{[contact.phone, contact.email].filter(Boolean).join(' · ')}</p>
      {loadFailed ? <LoadFailed what="tenancies" onRetry={() => void fetchTenancies()} loading={false} /> : (
        <Form
          form={form}
          layout="vertical"
          initialValues={{ tenancyId: contact.tenancyId, tenantName: contact.tenantName }}
          onFinish={values => void save(values)}
        >
          <Form.Item name="tenancyId" label="Tenancy">
            <Select
              allowClear
              loading={!tenancies}
              disabled={!tenancies}
              placeholder="Not known"
              options={tenancies?.map(tenancy => ({ value: tenancy.id, label: tenancyLabel(tenancy) }))}
            />
          </Form.Item>
          <Form.Item name="tenantName" label="Name" extra="Leave this empty to show the names on the tenancy. An import keeps what you save here as long as the phone or email stays the same.">
            <Input maxLength={200} />
          </Form.Item>
        </Form>
      )}
    </Modal>
  );
};

/** Whose phone and email these are, with a button to set it. It says so when they are of someone who has left. */
export const ContactTenant: React.FC<ContactTenantProps> = ({ contact, onSaved }) => {
  const [editing, setEditing] = useState(false);
  const name = contact.hasLeft ? null : contact.tenant;
  const label = `Whose contact is ${contact.phone || contact.email}?`;
  return (
    <div className="contact-tenant">
      {contact.hasLeft && <Tag>Former tenant</Tag>}
      {name && <span className="contact-tenant-name">{name}</span>}
      {!contact.isFormer && (name || contact.hasLeft
        ? <Button size="small" type="text" icon={<EditOutlined />} aria-label={label} onClick={() => setEditing(true)} />
        : <Button size="small" type="link" className="contact-tenant-add" aria-label={label} onClick={() => setEditing(true)}>Add name</Button>)}
      {editing && <ContactTenantModal contact={contact} onClose={() => setEditing(false)} onSaved={onSaved} />}
    </div>
  );
};
