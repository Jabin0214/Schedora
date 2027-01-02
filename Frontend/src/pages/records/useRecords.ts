import { useCallback, useEffect, useRef, useState } from 'react';
import { propertyHub, type RecordFilter } from '../../api/propertyHub';
import type { HubRecordSummary } from '../../types/propertyHub';

/** The notes and rules that fit the filter, read again whenever `pageData` is another object. Typing in the search does not send a request for each letter. */
export function useRecords({ query, category, buildingId, propertyId, companyWide, includeArchived }: RecordFilter, pageData?: unknown) {
  const [records, setRecords] = useState<HubRecordSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState(query);
  const latest = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const reload = useCallback(async () => {
    // An answer that arrives after a newer request must not replace the newer one.
    const request = ++latest.current;
    setLoading(true);
    try {
      const found = await propertyHub.records({ query: search, category, buildingId, propertyId, companyWide, includeArchived });
      if (request !== latest.current) return;
      setRecords(found);
      setLoadFailed(false);
    } catch {
      if (request === latest.current) setLoadFailed(true);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [search, category, buildingId, propertyId, companyWide, includeArchived]);

  useEffect(() => {
    reload();
  }, [reload, pageData]);

  return { records, loading, loadFailed, reload };
}
