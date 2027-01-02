import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Input, Modal, Spin } from 'antd';
import { CopyOutlined, MailOutlined } from '@ant-design/icons';
import api from '../../api';
import { API_ENDPOINTS } from '../../config/api';
import { LoadFailed } from '../../components/LoadFailed';
import { modalStyles } from '../../components/modalStyles';
import type { CombinedTask, TenantContact } from '../../types/api';
import { copyText } from '../../utils/copyText';
import { emailTenant } from '../../utils/contactTenant';
import { buildMailtoLink, buildTenantEmail, getTenantEmails } from '../../utils/tenantEmail';

interface TenantEmailModalProps {
  /** A task, or a property that has no task yet. */
  task: Pick<CombinedTask, 'propertyId' | 'propertyAddress' | 'scheduledAt' | 'type'>;
  onClose: () => void;
}

const labelStyle: React.CSSProperties = { fontWeight: 600, marginBottom: 4 };

/** Prepares the email that arranges a task with the tenant. Nothing is sent from Schedora. */
export const TenantEmailModal: React.FC<TenantEmailModalProps> = ({ task, onClose }) => {
  const [initial] = useState(() => buildTenantEmail(task));
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [contacts, setContacts] = useState<TenantContact[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<TenantContact[]>(`${API_ENDPOINTS.tenantContacts}/property/${task.propertyId}`);
      setContacts(res.data);
      setSelected(getTenantEmails(res.data.filter(contact => !contact.hasLeft)));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [task.propertyId]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const current = (contacts ?? []).filter(contact => !contact.hasLeft);
  const currentEmails = getTenantEmails(current);
  const currentKeys = new Set(currentEmails.map(email => email.toLowerCase()));
  const formerEmails = getTenantEmails((contacts ?? []).filter(contact => contact.hasLeft))
    .filter(email => !currentKeys.has(email.toLowerCase()));
  const emails = [
    ...currentEmails.map(email => ({ label: [email, emailTenant(current, email)].filter(Boolean).join(' · '), value: email })),
    ...formerEmails.map(email => ({ label: `${email} (former tenant)`, value: email })),
  ];
  const phones = Array.from(new Set(current.map(contact => contact.phone).filter(Boolean)));

  return (
    <Modal
      title="Email Tenant"
      open
      onCancel={onClose}
      styles={modalStyles}
      footer={
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
          <Button icon={<CopyOutlined />} onClick={() => copyText(body)}>Copy text</Button>
          <Button
            type="primary"
            icon={<MailOutlined />}
            disabled={selected.length === 0}
            href={selected.length > 0 ? buildMailtoLink(selected, subject, body) : undefined}
          >
            Open in email app
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={labelStyle}>To</div>
          {loadFailed ? (
            <LoadFailed what="tenant contacts" onRetry={fetchContacts} loading={loading} />
          ) : loading ? (
            <Spin size="small" />
          ) : emails.length > 0 ? (
            <Checkbox.Group
              value={selected}
              onChange={setSelected}
              options={emails}
              style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowWrap: 'anywhere' }}
            />
          ) : (
            <Alert
              type="info"
              showIcon
              title="No tenant email saved for this property"
              description={phones.length > 0 ? `Phone: ${phones.join(', ')}. You can copy the text and send it as a message.` : undefined}
            />
          )}
        </div>
        <div>
          <div style={labelStyle}>Subject</div>
          <Input value={subject} onChange={event => setSubject(event.target.value)} aria-label="Subject" />
        </div>
        <div>
          <div style={labelStyle}>Message</div>
          <Input.TextArea
            value={body}
            onChange={event => setBody(event.target.value)}
            autoSize={{ minRows: 8, maxRows: 16 }}
            aria-label="Message"
          />
        </div>
      </div>
    </Modal>
  );
};
