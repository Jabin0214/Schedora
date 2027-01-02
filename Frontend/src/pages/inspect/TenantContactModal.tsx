import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Modal, Space, Spin, Tag } from 'antd';
import { MailOutlined, MessageOutlined, PhoneOutlined } from '@ant-design/icons';
import api from '../../api';
import { API_ENDPOINTS } from '../../config/api';
import { LoadFailed } from '../../components/LoadFailed';
import type { TenantContact } from '../../types/api';
import { emailTenant, phoneTenant } from '../../utils/contactTenant';
import { getTenantEmails } from '../../utils/tenantEmail';
import { getTenantPhones } from '../../utils/tenantPhone';

interface TenantContactModalProps {
  propertyId: number;
  address: string;
  onClose: () => void;
}

/** Saved contacts of a property, ready to call or message from the phone in hand. */
export const TenantContactModal: React.FC<TenantContactModalProps> = ({ propertyId, address, onClose }) => {
  const [contacts, setContacts] = useState<TenantContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<TenantContact[]>(`${API_ENDPOINTS.tenantContacts}/property/${propertyId}`);
      setContacts(res.data);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  // Former tenants come last, and only with details that no current tenant has.
  const current = contacts.filter(contact => !contact.hasLeft);
  const currentPhones = new Set(getTenantPhones(current).map(phone => phone.dial));
  const currentEmails = new Set(getTenantEmails(current).map(email => email.toLowerCase()));
  const sorted = [...current, ...contacts.filter(contact => contact.hasLeft)];
  const phones = getTenantPhones(sorted);
  const emails = getTenantEmails(sorted);
  const formerTag = <Tag style={{ marginLeft: 8 }}>前租客</Tag>;
  const nameLine = (name: string) => name && <div className="due-meta">{name}</div>;

  return (
    <Modal title={`联系租客 · ${address}`} open onCancel={onClose} footer={null}>
      {loadFailed ? (
        <LoadFailed what="tenant contacts" onRetry={fetchContacts} loading={loading} />
      ) : loading ? (
        <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
      ) : phones.length + emails.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="这个物业没有保存租客联系方式" />
      ) : (
        <div className="inspect-contact-list">
          {phones.map(phone => (
            <div className="inspect-contact-row" key={phone.dial}>
              <span className="inspect-contact-value">{phone.label}{!currentPhones.has(phone.dial) && formerTag}{nameLine(phoneTenant(contacts, phone.dial))}</span>
              <Space size={8}>
                <Button type="primary" icon={<PhoneOutlined />} href={`tel:${phone.dial}`}>打电话</Button>
                <Button icon={<MessageOutlined />} href={`sms:${phone.dial}`}>发短信</Button>
              </Space>
            </div>
          ))}
          {emails.map(email => (
            <div className="inspect-contact-row" key={email}>
              <span className="inspect-contact-value">{email}{!currentEmails.has(email.toLowerCase()) && formerTag}{nameLine(emailTenant(contacts, email))}</span>
              <Button icon={<MailOutlined />} href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`}>写邮件</Button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};
