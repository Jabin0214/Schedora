import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Spin, Tag } from 'antd';
import { ArrowLeftOutlined, EditOutlined } from '@ant-design/icons';
import { Link, useParams } from 'react-router-dom';
import { isAxiosError } from '../api';
import { propertyHub } from '../api/propertyHub';
import { EmailLink } from '../components/EmailLink';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import type { BuildingWithUnits } from '../types/propertyHub';
import { handleApiError } from '../utils/errorHandler';
import { BuildingFormModal } from './buildings/BuildingFormModal';
import { buildingTitle } from './buildings/buildingText';
import { DetailSection, Facts } from './properties/DetailSection';
import { UNIT_TYPES } from './properties/hubFields';
import { activeTenancyText, formatDay } from './properties/tenancyText';
import { DocumentsSection } from './records/DocumentsSection';
import { RecordsSection } from './records/RecordsSection';

const BuildingDetailsPage: React.FC = () => {
  const buildingId = Number(useParams<{ id: string }>().id);
  const [building, setBuilding] = useState<BuildingWithUnits | null>(null);
  const [loading, setLoading] = useState(Number.isFinite(buildingId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(false);

  const fetchBuilding = useCallback(async () => {
    if (!Number.isFinite(buildingId)) return;
    setLoading(true);
    try {
      setBuilding(await propertyHub.building(buildingId));
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(!(isAxiosError(error) && error.response?.status === 404));
      handleApiError(error, 'Failed to fetch the building');
    } finally {
      setLoading(false);
    }
  }, [buildingId]);

  useEffect(() => {
    fetchBuilding();
  }, [fetchBuilding]);

  return (
    <div>
      <div className="property-nav">
        <Link to="/buildings"><ArrowLeftOutlined /> Buildings</Link>
        <RefreshButton loading={loading} onClick={fetchBuilding} />
      </div>

      {loadFailed && <LoadFailed what="this building" onRetry={fetchBuilding} loading={loading} />}

      <Spin spinning={loading}>
        {building ? (
          <>
            <div className="property-summary">
              <h1>{buildingTitle(building)}</h1>
              <div className="due-meta">{[building.streetAddress, building.suburb, building.postcode].filter(Boolean).join(', ')}</div>
              <div className="property-actions">
                <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit</Button>
              </div>
            </div>

            <div className="property-columns">
              <div>
                <DetailSection title="Units" count={building.unitCount}>
                  {building.units.length === 0 && (
                    <div className="tasks-empty">No units yet. Open a property and choose this building under Unit details.</div>
                  )}
                  {building.units.map(unit => (
                    <div className="record-row" key={unit.propertyId}>
                      <div className="due-main">
                        <Link to={`/properties/${unit.propertyId}`} className="due-address">{unit.propertyAddress}</Link>
                        {unit.unitType !== 'Room' && <Tag className="record-tag">{UNIT_TYPES[unit.unitType]}</Tag>}
                        {!unit.isActive && <Tag className="record-tag">No longer managed</Tag>}
                        {unit.activeTenancies.map((tenancy, index) => (
                          <div className="due-meta" key={index}>{activeTenancyText(tenancy)}</div>
                        ))}
                      </div>
                    </div>
                  ))}
                </DetailSection>

                <RecordsSection buildingId={building.id} pageData={building} />

                <DocumentsSection buildingId={building.id} pageData={building} />
              </div>

              <div>
                <DetailSection title="Manager">
                  <Facts items={[
                    ['Name', building.managerName],
                    ['Phone', building.managerPhone && <a href={`tel:${building.managerPhone.replace(/[^\d+]/g, '')}`}>{building.managerPhone}</a>],
                    ['Email', building.managerEmail && <EmailLink email={building.managerEmail} />],
                  ]} />
                </DetailSection>
                <DetailSection title="Access">
                  <Facts items={[['Access', building.accessNotes]]} />
                </DetailSection>
                <DetailSection title="Utilities">
                  <Facts items={[
                    ['Cold water', building.coldWater],
                    ['Hot water', building.hotWater],
                    ['Power', building.power],
                    ['Internet', building.internet],
                  ]} />
                </DetailSection>
                <DetailSection title="Other">
                  <Facts items={[
                    ['Body corporate', building.bodyCorporateNumber],
                    ['Payment code', building.paymentReferenceCode],
                    ['Notes', building.notes],
                    ['Source', building.source],
                    ['Checked', building.verifiedOn && formatDay(building.verifiedOn)],
                  ]} />
                </DetailSection>
              </div>
            </div>

            {editing && (
              <BuildingFormModal building={building} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); fetchBuilding(); }} />
            )}
          </>
        ) : loading || loadFailed ? (
          <div style={{ minHeight: 120 }} />
        ) : (
          <Empty description="Building not found" />
        )}
      </Spin>
    </div>
  );
};

export default BuildingDetailsPage;
