import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Empty, Input, Segmented, Spin, Tag } from 'antd';
import { EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import { API_ENDPOINTS } from '../config/api';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import type { DueInspection, Property, TenantContact } from '../types/api';
import { compareAddresses, groupByBuilding, splitAddress, splitUnit } from '../utils/address';
import { normalizeBillingPolicy } from '../utils/billingPolicy';
import { handleApiError } from '../utils/errorHandler';
import { PropertyFormModal } from './properties/PropertyFormModal';
import { formatDay, leaseEndNotice } from './properties/tenancyText';

type StatusFilter = 'active' | 'inactive' | 'all';

const PropertiesPage: React.FC = () => {
  const navigate = useNavigate();
  const [properties, setProperties] = useState<Property[]>([]);
  /** Phones and emails of every tenant by property, for the search. */
  const [contactText, setContactText] = useState<Map<number, string>>(new Map());
  /** When the next routine inspection is due, for properties that have none planned. */
  const [dueDates, setDueDates] = useState<Map<number, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  /** null while a new property is being added. */
  const [editing, setEditing] = useState<Property | null | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  // In the address bar, so that going back from a property returns to the same results.
  const [searchParams, setSearchParams] = useSearchParams();
  const searchText = searchParams.get('q') ?? '';

  const groups = useMemo(() => {
    const words = searchText.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = properties.filter(p => {
      if (statusFilter !== 'all' && (p.isActive !== false) !== (statusFilter === 'active')) return false;
      const tenants = (p.activeTenancies ?? []).map(tenancy => tenancy.tenantNames ?? '').join(' ');
      const text = `${p.address} ${p.buildingName ?? ''} ${p.ownerName ?? ''} ${tenants} ${contactText.get(p.id) ?? p.tenantContactSummary ?? ''}`.toLowerCase();
      return words.every(word => text.includes(word));
    });
    return groupByBuilding(matching.sort((a, b) => compareAddresses(a.address, b.address)));
  }, [properties, contactText, searchText, statusFilter]);
  const isSearching = searchText.trim() !== '';
  const shownCount = groups.reduce((sum, group) => sum + group.items.length, 0);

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

  useEffect(() => {
    api.get<TenantContact[]>(API_ENDPOINTS.tenantContacts).then(res => {
      const texts = new Map<number, string>();
      for (const { propertyId, phone, email } of res.data) {
        // The number is also added without spaces, so that it is found however it is typed.
        texts.set(propertyId, `${texts.get(propertyId) ?? ''} ${phone} ${phone.replace(/[^\d+/]/g, '')} ${email}`);
      }
      setContactText(texts);
    }).catch(() => { /* The search then covers the first contact, which comes with the property. */ });
  }, []);

  useEffect(() => {
    api.get<DueInspection[]>(API_ENDPOINTS.dueInspections, { params: { withinDays: 366 } }).then(res => {
      setDueDates(new Map(res.data.flatMap(due => due.dueDate ? [[due.propertyId, due.dueDate]] : [])));
    }).catch(() => { /* Scheduled visits come with the property. */ });
  }, []);

  const closeForm = () => setEditing(undefined);

  const renderProperty = (property: Property, inBuilding: boolean) => {
    const { street, area } = splitAddress(property.address);
    const { unit } = splitUnit(property.address);
    const isActive = property.isActive !== false;
    const ending = (property.activeTenancies ?? []).filter(tenancy => tenancy.endDate);
    return (
      <div className="record-row property-row" key={property.id}>
        <div className="due-main">
          <Link to={`/properties/${property.id}`} className="due-address" title={property.address}>
            {inBuilding && unit ? `Unit ${unit}` : street}
          </Link>
          {!inBuilding && area && <span className="task-area">{area}</span>}
          {!isActive && <Tag className="record-tag">No longer managed</Tag>}
          <div className="due-meta">
            {normalizeBillingPolicy(property.billingPolicy) === 'SixMonthFree' ? '6-Month Free' : '3-Month Toggle'}
            {property.ownerName && ` · ${property.ownerName}`}
          </div>
        </div>
        <div className="property-row-date">
          <span>Lease end</span>
          {ending.length > 0 ? ending.map(({ endDate, subUnit, tenantNames }, index) => (
            <div key={index} className={leaseEndNotice(endDate)?.overdue ? 'property-row-overdue' : undefined}>
              {formatDay(endDate!)}
              {ending.length > 1 && <span className="property-row-whose">{subUnit ?? tenantNames ?? 'Tenant not recorded'}</span>}
            </div>
          )) : <div>–</div>}
        </div>
        <div className="property-row-date">
          <span>Next inspection</span>
          <div>{property.nextInspectionAt ? formatDay(property.nextInspectionAt)
            : isActive && dueDates.has(property.id) ? `Due ${formatDay(dueDates.get(property.id)!)}` : '–'}</div>
        </div>
        <div className="property-row-contact">
          {property.tenantContactSummary
            ? <>{property.tenantContactSummary}{(property.tenantContactCount ?? 0) > 1 && ` +${property.tenantContactCount! - 1}`}</>
            : 'No tenant contact'}
        </div>
        <div className="task-actions">
          <Button type="text" icon={<EditOutlined />} aria-label={`Edit ${street}`} onClick={() => setEditing(property)} />
          {isActive && (
            <Button icon={<PlusOutlined />} aria-label={`Add task for ${street}`} onClick={() => navigate(`/tasks?add=${property.id}`)}>Task</Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Properties</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchProperties} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing(null)}>Add Property</Button>
        </div>
      </div>

      <div className="list-filters">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search address, building, owner or tenant"
          aria-label="Search properties"
          value={searchText}
          onChange={event => setSearchParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
        />
        <Segmented<StatusFilter>
          aria-label="Property status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'No longer managed' }, { value: 'all', label: 'All' }]}
        />
        <span className="list-count">{shownCount} {shownCount === 1 ? 'property' : 'properties'}</span>
      </div>

      {loadFailed && <LoadFailed what="properties" onRetry={fetchProperties} loading={loading} />}

      <Spin spinning={loading}>
        {groups.length === 0 && !loading && !loadFailed && <Empty description="No properties" />}
        <div className="record-list">
          {groups.map(group => group.items.length === 1 ? renderProperty(group.items[0], false) : (
            // The key makes a search open the building, and clearing it close the building again.
            <details className="property-building" key={`${group.building}-${isSearching}`} open={isSearching}>
              <summary>{group.building}<span>{group.items.length} units</span></summary>
              {group.items.map(property => renderProperty(property, true))}
            </details>
          ))}
        </div>
      </Spin>

      {editing !== undefined && (
        <PropertyFormModal
          property={editing}
          onClose={closeForm}
          onSaved={() => { closeForm(); fetchProperties(); }}
          onDeleted={id => { closeForm(); setProperties(current => current.filter(p => p.id !== id)); }}
        />
      )}
    </div>
  );
};

export default PropertiesPage;
