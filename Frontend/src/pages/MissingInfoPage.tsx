import React, { useCallback, useEffect, useState } from 'react';
import { Button, Checkbox, Empty, Spin, Tag } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { propertyHub } from '../api/propertyHub';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import type { Building, MissingInfo } from '../types/propertyHub';
import { handleApiError } from '../utils/errorHandler';
import { MissingInfoForm } from './missing/MissingInfoForm';
import { countMissing, fieldsOf, KINDS, selectEntries } from './missing/missingInfo';
import { DetailSection } from './properties/DetailSection';

const keyOf = ({ kind, id }: MissingInfo) => `${kind}-${id}`;
const labelOf = ({ kind }: MissingInfo, field: string) => fieldsOf(kind).find(({ name }) => name === field)?.label ?? field;

const MissingInfoPage: React.FC = () => {
  const [entries, setEntries] = useState<MissingInfo[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [withNotApplicable, setWithNotApplicable] = useState(false);
  // What is being worked through. It stays the same while entries leave the list after saving.
  const [queue, setQueue] = useState<{ field: string | null; keys: string[]; index: number } | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const [found, allBuildings] = await Promise.all([propertyHub.missingInfo(), propertyHub.buildings()]);
      setEntries(found);
      setBuildings(allBuildings);
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch missing information');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  const counts = countMissing(entries);
  // Once the last one is filled in, the filter is gone and everything is shown again.
  const field = counts.find(c => c.field === searchParams.get('field'))?.field ?? null;
  const shown = selectEntries(entries, field, withNotApplicable);
  // Others work too: what is no longer missing is passed over.
  const isOpen = (entry: MissingInfo) => !queue?.field || [...entry.missing, ...entry.notApplicable].includes(queue.field);
  const open = new Map(entries.filter(isOpen).map(entry => [keyOf(entry), entry]));
  const index = queue ? queue.keys.findIndex((key, i) => i >= queue.index && open.has(key)) : -1;
  const current = queue && open.get(queue.keys[index]);

  const choose = (name: string | null) => setSearchParams(name ? { field: name } : {}, { replace: true });
  const goOn = () => setQueue(queue && index + 1 < queue.keys.length ? { ...queue, index: index + 1 } : null);

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Missing info</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchEntries} />
        </div>
      </div>

      <div className="missing-filters" role="group" aria-label="Show one field">
        <Button type={field ? 'default' : 'primary'} aria-pressed={!field} onClick={() => choose(null)}>All {entries.filter(e => e.missing.length > 0).length}</Button>
        {counts.map(({ field: name, label, count }) => (
          <Button key={name} type={field === name ? 'primary' : 'default'} aria-pressed={field === name} onClick={() => choose(name)}>{label} {count}</Button>
        ))}
      </div>
      <Checkbox checked={withNotApplicable} onChange={event => setWithNotApplicable(event.target.checked)}>Show not applicable</Checkbox>

      {loadFailed && <LoadFailed what="missing information" onRetry={fetchEntries} loading={loading} />}

      <Spin spinning={loading && entries.length === 0}>
        {shown.length === 0 && !loading && !loadFailed && <Empty description="Nothing is missing" />}
        <div className="missing-list">
          {(Object.keys(KINDS) as MissingInfo['kind'][]).map(kind => {
            const ofKind = shown.filter(entry => entry.kind === kind);
            return ofKind.length > 0 && (
              <DetailSection key={kind} title={KINDS[kind]} count={ofKind.length}>
                {ofKind.map(entry => (
                  <button
                    type="button"
                    className="hub-record-head missing-entry"
                    key={entry.id}
                    onClick={() => setQueue({ field, keys: shown.map(keyOf), index: shown.indexOf(entry) })}
                  >
                    <span className="due-address">{entry.title}</span>
                    {entry.detail && <span className="due-meta">{entry.detail}</span>}
                    <span className="missing-tags">
                      {entry.missing.map(name => <Tag key={name} color="orange">{labelOf(entry, name)}</Tag>)}
                      {withNotApplicable && entry.notApplicable.map(name => <Tag key={name}>{labelOf(entry, name)}: not applicable</Tag>)}
                    </span>
                  </button>
                ))}
              </DetailSection>
            );
          })}
        </div>
      </Spin>

      {queue && current && (
        <MissingInfoForm
          key={keyOf(current)}
          entry={current}
          field={queue.field}
          buildings={buildings}
          position={`${index + 1} of ${queue.keys.length}`}
          onNext={goOn}
          onSaved={fetchEntries}
          onOutdated={fetchEntries}
          onClose={() => setQueue(null)}
        />
      )}
    </div>
  );
};

export default MissingInfoPage;
