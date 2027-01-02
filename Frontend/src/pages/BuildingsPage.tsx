import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Input, Spin } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Link, useSearchParams } from 'react-router-dom';
import { propertyHub } from '../api/propertyHub';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import type { Building } from '../types/propertyHub';
import { handleApiError } from '../utils/errorHandler';
import { BuildingFormModal } from './buildings/BuildingFormModal';
import { buildingTitle, matchesBuilding } from './buildings/buildingText';

const BuildingsPage: React.FC = () => {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  // In the address bar, so that going back from a building returns to the same results.
  const [searchParams, setSearchParams] = useSearchParams();
  const searchText = searchParams.get('q') ?? '';
  const shown = buildings.filter(building => matchesBuilding(building, searchText));

  const fetchBuildings = useCallback(async () => {
    setLoading(true);
    try {
      setBuildings(await propertyHub.buildings());
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch buildings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBuildings();
  }, [fetchBuildings]);

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Buildings</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchBuildings} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>Add Building</Button>
        </div>
      </div>

      <div className="list-filters">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search name, address or manager"
          aria-label="Search buildings"
          value={searchText}
          onChange={event => setSearchParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
        />
        <span className="list-count">{shown.length} {shown.length === 1 ? 'building' : 'buildings'}</span>
      </div>

      {loadFailed && <LoadFailed what="buildings" onRetry={fetchBuildings} loading={loading} />}

      <Spin spinning={loading}>
        {shown.length === 0 && !loading && !loadFailed && <Empty description="No buildings" />}
        <div className="record-list">
          {shown.map(building => (
            <div className="record-row" key={building.id}>
              <div className="due-main">
                <Link to={`/buildings/${building.id}`} className="due-address">{buildingTitle(building)}</Link>
                <div className="due-meta">
                  {[building.name && building.streetAddress, building.suburb, building.managerName].filter(Boolean).join(' · ')}
                </div>
              </div>
              <span className="due-meta">{building.unitCount} {building.unitCount === 1 ? 'unit' : 'units'}</span>
            </div>
          ))}
        </div>
      </Spin>

      {adding && (
        <BuildingFormModal building={null} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); fetchBuildings(); }} />
      )}
    </div>
  );
};

export default BuildingsPage;
