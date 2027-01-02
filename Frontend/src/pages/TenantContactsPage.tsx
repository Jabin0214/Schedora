import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Empty, Input, Space, Spin, Tag, message } from 'antd';
import { SearchOutlined, UploadOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import api from '../api';
import { API_ENDPOINTS } from '../config/api';
import { IndTitle } from '../components/shared';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { compareAddresses, splitAddress } from '../utils/address';
import { handleApiError } from '../utils/errorHandler';
import { buildMailtoLink, getTenantEmails } from '../utils/tenantEmail';
import { getTenantPhones } from '../utils/tenantPhone';
import { describeLeaseEnd } from '../utils/leaseDate';
import type { TenantContact, TenantContactImportResponse } from '../types/api';
import { ContactTenant } from './contacts/ContactTenant';
import { ImportContactsModal } from './contacts/ImportContactsModal';

const PROPERTIES_SHOWN = 50;

interface PropertyContacts {
  id: number;
  address: string;
  contacts: TenantContact[];
}

function groupContacts(contacts: TenantContact[]): PropertyContacts[] {
  const properties = new Map<number, PropertyContacts>();
  for (const contact of contacts) {
    const property = properties.get(contact.propertyId);
    if (property) property.contacts.push(contact);
    else properties.set(contact.propertyId, { id: contact.propertyId, address: contact.propertyAddress, contacts: [contact] });
  }
  return Array.from(properties.values());
}

const ImportSummary: React.FC<{ result: TenantContactImportResponse }> = ({ result }) => (
  <Space size={6} wrap>
    <Tag color="green">{result.importedRows} imported</Tag>
    <Tag color="blue">{result.matchedProperties} properties</Tag>
    <Tag color="cyan">{result.newOrChangedRows} new/changed</Tag>
    <Tag>{result.unchangedRows} unchanged</Tag>
    <Tag>{result.skippedRows} blank skipped</Tag>
    {result.removedOldContacts > 0 && <Tag color="red">{result.removedOldContacts} old removed</Tag>}
    <Tag color={result.unmatchedRows > 0 ? 'gold' : 'default'}>{result.unmatchedRows} unmatched</Tag>
  </Space>
);

const TenantContactsPage: React.FC = () => {
  const [contacts, setContacts] = useState<TenantContact[]>([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [importResult, setImportResult] = useState<TenantContactImportResponse | null>(null);

  const fetchContacts = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await api.get<TenantContact[]>(API_ENDPOINTS.tenantContacts, {
        params: searchText.trim() ? { search: searchText.trim() } : undefined,
        signal,
      });
      if (signal?.aborted) return;
      setContacts(res.data);
      setLoadFailed(false);
    } catch (error) {
      if (signal?.aborted) return;
      // Contacts of an earlier search must not be read as results of this one.
      setContacts([]);
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch tenant contacts');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [searchText]);

  // Wait for a pause in typing, and drop replies to earlier searches.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => fetchContacts(controller.signal), 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchContacts]);

  const handleImported = (result: TenantContactImportResponse) => {
    setImportOpen(false);
    setImportResult(result);
    message.success(`Imported ${result.importedRows} tenant contacts${result.removedOldContacts > 0 ? `, removed ${result.removedOldContacts} old` : ''}`);
    fetchContacts();
  };

  const unmatchedPreview = useMemo(() => importResult?.unmatched.slice(0, 8) ?? [], [importResult]);
  const properties = useMemo(
    () => groupContacts(contacts).sort((a, b) => compareAddresses(a.address, b.address)),
    [contacts],
  );
  const shown = showAll ? properties : properties.slice(0, PROPERTIES_SHOWN);

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Tenant Contacts</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={() => fetchContacts()} />
          <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>Import CSV</Button>
        </div>
      </div>

      <div className="list-filters">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search address, tenant, phone or email"
          aria-label="Search tenant contacts"
          value={searchText}
          onChange={event => { setSearchText(event.target.value); setShowAll(false); }}
        />
        <span className="list-count">{properties.length} properties · {contacts.length} contacts</span>
      </div>

      {importResult && (
        <Alert
          style={{ marginBottom: 12 }}
          type={importResult.unmatchedRows > 0 ? 'warning' : 'success'}
          showIcon
          closable={{ onClose: () => setImportResult(null) }}
          title={<ImportSummary result={importResult} />}
          description={
            unmatchedPreview.length > 0
              ? unmatchedPreview.map(row => row.sourceAddress).join(' · ')
              : 'All contact rows with phone or email were matched to properties.'
          }
        />
      )}

      {loadFailed && <LoadFailed what="tenant contacts" onRetry={() => fetchContacts()} loading={loading} />}

      <Spin spinning={loading}>
        {properties.length === 0 && !loading && !loadFailed && <Empty description="No tenant contacts" />}
        <div className="record-list">
          {shown.map(property => {
            const { street, area } = splitAddress(property.address);
            return (
              <div className="record-row contact-row" key={property.id}>
                <div className="due-main">
                  <Link to={`/properties/${property.id}`} className="due-address" title={property.address}>{street}</Link>
                  {area && <span className="task-area">{area}</span>}
                  {property.contacts.find(contact => !contact.hasLeft)?.currentTenants?.map((names, index) => (
                    <div className="due-meta" key={index}>{names}</div>
                  ))}
                </div>
                <div>
                  {property.contacts.map(contact => (
                    <div className="contact-line" key={contact.id}>
                      <ContactTenant contact={contact} onSaved={() => fetchContacts()} />
                      <span className="contact-phones">
                        {getTenantPhones([contact]).map(phone => <a key={phone.dial} href={`tel:${phone.dial}`}>{phone.label}</a>)}
                        {getTenantPhones([contact]).length === 0 && contact.phone}
                      </span>
                      <span className="contact-email">
                        {getTenantEmails([contact]).map(email => <a key={email} href={buildMailtoLink([email], '', '')}>{email}</a>)}
                        {getTenantEmails([contact]).length === 0 && contact.email}
                      </span>
                      <span className="due-meta">
                        {contact.leaseDateEnded && describeLeaseEnd(contact.leaseDateEnded)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {properties.length > shown.length && (
          <Button type="link" onClick={() => setShowAll(true)}>Show {properties.length - shown.length} more</Button>
        )}
      </Spin>

      {importOpen && <ImportContactsModal onClose={() => setImportOpen(false)} onImported={handleImported} />}
    </div>
  );
};

export default TenantContactsPage;
