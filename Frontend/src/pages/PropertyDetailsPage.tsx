import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Spin, Tag } from 'antd';
import {
  ArrowLeftOutlined, EditOutlined, EnvironmentOutlined, MailOutlined, PlusOutlined,
} from '@ant-design/icons';
import { Link, useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import api, { isAxiosError } from '../api';
import { API_ENDPOINTS } from '../config/api';
import { EmailLink } from '../components/EmailLink';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { TenantPhoneLinks } from '../components/TenantPhoneLinks';
import { handleApiError } from '../utils/errorHandler';
import { splitAddress } from '../utils/address';
import { normalizeBillingPolicy } from '../utils/billingPolicy';
import { describeLeaseEnd } from '../utils/leaseDate';
import { bySchedule } from '../utils/taskOrder';
import { buildDirectionsLink, getTenantPhones } from '../utils/tenantPhone';
import { InspectionType } from '../types/api';
import type { CombinedTask, InspectionRecordDto, Property, TenantContact } from '../types/api';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import { ContactTenant } from './contacts/ContactTenant';
import { DetailSection } from './properties/DetailSection';
import { DetailsSections } from './properties/DetailsSections';
import { PropertyFormModal } from './properties/PropertyFormModal';
import { CurrentTenancySection, PastTenanciesSection } from './properties/TenancySections';
import { formatDay } from './properties/tenancyText';
import { usePropertyHub } from './properties/usePropertyHub';
import { DocumentsSection } from './records/DocumentsSection';
import { RecordsSection } from './records/RecordsSection';
import { formatPlannedTime } from './tasks/agenda';
import { TenantEmailModal } from './tasks/TenantEmailModal';

const RECORDS_SHOWN = 5;

const PropertyDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const propertyId = Number(id);
  const navigate = useNavigate();
  const { getType } = useInspectionTypes();
  const hub = usePropertyHub(propertyId);
  const [property, setProperty] = useState<Property | null>(null);
  const [contacts, setContacts] = useState<TenantContact[]>([]);
  const [tasks, setTasks] = useState<CombinedTask[]>([]);
  const [records, setRecords] = useState<InspectionRecordDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [showAllRecords, setShowAllRecords] = useState(false);

  const fetchPropertyInfo = useCallback(async () => {
    if (!Number.isFinite(propertyId)) return;
    setLoading(true);
    try {
      const [propertyRes, contactsRes, tasksRes, recordsRes] = await Promise.all([
        api.get<Property>(`${API_ENDPOINTS.properties}/${propertyId}`),
        api.get<TenantContact[]>(`${API_ENDPOINTS.tenantContacts}/property/${propertyId}`),
        api.get<CombinedTask[]>(API_ENDPOINTS.inspectionTasks, { params: { includeInactive: true } }),
        api.get<InspectionRecordDto[]>(API_ENDPOINTS.inspectionRecords, { params: { propertyId } }),
      ]);
      setProperty(propertyRes.data);
      setContacts(contactsRes.data);
      setTasks(tasksRes.data.filter(task => task.propertyId === propertyId).sort(bySchedule));
      setRecords(recordsRes.data);
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(!(isAxiosError(error) && error.response?.status === 404));
      handleApiError(error, 'Failed to fetch property info');
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    fetchPropertyInfo();
  }, [fetchPropertyInfo]);

  const reloadContacts = async () => {
    try {
      setContacts((await api.get<TenantContact[]>(`${API_ENDPOINTS.tenantContacts}/property/${propertyId}`)).data);
    } catch (error) {
      handleApiError(error, 'Tenant contacts could not be refreshed');
    }
  };

  // Whose contact it is, and whether they have left, depends on the tenancies.
  const handleTenancySaved = () => {
    hub.reload();
    void reloadContacts();
  };

  const { street, area } = splitAddress(property?.address);
  // Only these start a new inspection cycle; a viewing or a repair visit does not.
  const lastInspection = records.find(r => r.type === InspectionType.Routine || r.type === InspectionType.MoveIn);
  const plannedTask = tasks.find(task => !task.scheduledAt || !dayjs(task.scheduledAt).isBefore(dayjs(), 'day'));
  const shownRecords = showAllRecords ? records : records.slice(0, RECORDS_SHOWN);

  return (
    <div>
      <div className="property-nav">
        <Link to="/properties"><ArrowLeftOutlined /> Properties</Link>
        <RefreshButton loading={loading || hub.loading} onClick={() => { fetchPropertyInfo(); hub.reload(); }} />
      </div>

      {loadFailed && <LoadFailed what="this property" onRetry={fetchPropertyInfo} loading={loading} />}

      <Spin spinning={loading}>
        {property ? (
          <>
            <div className="property-summary">
              <h1>
                {street}
                {area && <span className="task-area">{area}</span>}
                {property.isActive === false && <Tag className="record-tag">No longer managed</Tag>}
              </h1>
              <div className="due-meta">
                {normalizeBillingPolicy(property.billingPolicy) === 'SixMonthFree' ? '6-Month Free' : '3-Month Toggle'}
                {lastInspection ? ` · last inspected ${formatDay(lastInspection.executionDate)}` : ' · no inspections yet'}
              </div>
              <div className="property-actions">
                {property.isActive !== false && (
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate(`/tasks?add=${property.id}`)}>Add Task</Button>
                )}
                <Button icon={<MailOutlined />} onClick={() => setEmailing(true)}>Email tenant</Button>
                <Button icon={<EnvironmentOutlined />} href={buildDirectionsLink(property.address)} target="_blank" rel="noreferrer">Directions</Button>
                <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit</Button>
              </div>
            </div>

            {hub.loadFailed && <LoadFailed what="tenancies and room details" onRetry={hub.reload} loading={hub.loading} />}

            <div className="property-columns">
              <div>
                {hub.details && <CurrentTenancySection propertyId={propertyId} tenancies={hub.tenancies} onSaved={handleTenancySaved} />}

                <DetailSection title="Open tasks" count={tasks.length}>
                  {tasks.length === 0 && <div className="tasks-empty">No open tasks</div>}
                  {tasks.map(task => {
                    const type = getType(task.type);
                    return (
                      <div className="record-row" key={task.id}>
                        <div className="due-main">
                          <Link className="due-address" to={`/tasks?edit=${task.id}`}>
                            {formatPlannedTime(task)}
                          </Link>
                          {type && <Tag color={type.color} className="record-tag">{type.name}</Tag>}
                          <Tag color={task.isBillable ? 'gold' : undefined} className="record-tag">{task.isBillable ? 'Charged' : 'Free'}</Tag>
                          {task.notes && <div className="task-notes">{task.notes}</div>}
                        </div>
                      </div>
                    );
                  })}
                </DetailSection>

                <RecordsSection propertyId={propertyId} pageData={property} />

                <DocumentsSection propertyId={propertyId} pageData={property} />

                <DetailSection title="Past inspections" count={records.length}>
                  {records.length === 0 && <div className="tasks-empty">No inspection records</div>}
                  {shownRecords.map(record => {
                    const type = getType(record.type);
                    return (
                      <div className="record-row" key={record.id}>
                        <div className="due-main property-record">
                          <span className="due-address">{formatDay(record.executionDate)}</span>
                          {type && <Tag color={type.color} className="record-tag">{type.name}</Tag>}
                          <Tag color={record.isCharged ? 'gold' : undefined} className="record-tag">{record.isCharged ? 'Charged' : 'Free'}</Tag>
                          {record.parkingFee ? <span className="due-meta"> Parking ${record.parkingFee.toFixed(2)}</span> : null}
                          {record.notes && (
                            <details className="record-details">
                              <summary>Notes</summary>
                              <div className="record-notes">{record.notes}</div>
                            </details>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {records.length > shownRecords.length && (
                    <Button type="link" onClick={() => setShowAllRecords(true)}>Show {records.length - shownRecords.length} more</Button>
                  )}
                </DetailSection>

                {hub.details && <PastTenanciesSection propertyId={propertyId} tenancies={hub.tenancies} onSaved={handleTenancySaved} />}
              </div>

              <div>
                <div className="property-contacts">
                  <DetailSection title="Tenant contacts" count={contacts.filter(contact => !contact.hasLeft).length}>
                    {contacts.length === 0 && <div className="tasks-empty">No tenant contacts</div>}
                    {contacts.map(contact => (
                      <div className="property-contact" key={contact.id}>
                        <ContactTenant contact={contact} onSaved={reloadContacts} />
                        <TenantPhoneLinks contacts={[contact]} hideNames />
                        {getTenantPhones([contact]).length === 0 && contact.phone && <div>{contact.phone}</div>}
                        {contact.email && <div><EmailLink email={contact.email} /></div>}
                        {contact.leaseDateEnded && <div className="due-meta">{describeLeaseEnd(contact.leaseDateEnded)}</div>}
                      </div>
                    ))}
                  </DetailSection>
                </div>

                {hub.details && <DetailsSections details={hub.details} onSaved={hub.reload} />}

                <DetailSection title="Property condition">
                  {property.propertyCondition
                    ? <div className="record-notes property-text">{property.propertyCondition}</div>
                    : <div className="tasks-empty">Nothing recorded</div>}
                </DetailSection>

                <DetailSection title="Owner">
                  {property.ownerName
                    ? <div className="property-text">{property.ownerName}</div>
                    : <div className="tasks-empty">Not recorded</div>}
                </DetailSection>
              </div>
            </div>

            {editing && (
              <PropertyFormModal
                property={property}
                onClose={() => setEditing(false)}
                onSaved={() => { setEditing(false); fetchPropertyInfo(); }}
                onDeleted={() => navigate('/properties', { replace: true })}
              />
            )}
            {emailing && (
              <TenantEmailModal
                task={plannedTask ?? { propertyId: property.id, propertyAddress: property.address, type: InspectionType.Routine }}
                onClose={() => setEmailing(false)}
              />
            )}
          </>
        ) : loading || loadFailed ? (
          <div style={{ minHeight: 120 }} />
        ) : (
          <Empty description="Property not found" />
        )}
      </Spin>
    </div>
  );
};

export default PropertyDetailsPage;
