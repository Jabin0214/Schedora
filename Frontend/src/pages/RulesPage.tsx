import React, { useState } from 'react';
import { Button, Checkbox, Empty, Input, Select, Spin } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import type { RecordCategory } from '../types/propertyHub';
import { RECORD_CATEGORIES } from './properties/hubFields';
import { RecordFormModal } from './records/RecordFormModal';
import { RecordRow } from './records/RecordRow';
import { useRecords } from './records/useRecords';

/** Notes and rules for the whole company. Those of a building or property are on its own page. */
const RulesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const [category, setCategory] = useState<RecordCategory>();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const { records, loading, loadFailed, reload } = useRecords({ query, category, companyWide: true, includeArchived });

  return (
    <div>
      <div className="page-toolbar">
        <IndTitle>Rules</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={reload} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>Add Rule</Button>
        </div>
      </div>

      <div className="list-filters">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search title and text"
          aria-label="Search rules"
          value={query}
          onChange={event => setSearchParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
        />
        <Select
          allowClear
          placeholder="All categories"
          aria-label="Category"
          style={{ minWidth: 150 }}
          value={category}
          onChange={setCategory}
          options={RECORD_CATEGORIES}
        />
        <Checkbox checked={includeArchived} onChange={event => setIncludeArchived(event.target.checked)}>Show archived</Checkbox>
        <span className="list-count">{records.length} {records.length === 1 ? 'entry' : 'entries'}</span>
      </div>

      {loadFailed && <LoadFailed what="rules" onRetry={reload} loading={loading} />}

      <Spin spinning={loading}>
        {records.length === 0 && !loading && !loadFailed && (
          <Empty description="Nothing found. Notes about one building or property are on its own page." />
        )}
        {records.map(record => <RecordRow key={record.id} summary={record} onChanged={reload} />)}
      </Spin>

      {adding && <RecordFormModal record={null} link={{}} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </div>
  );
};

export default RulesPage;
