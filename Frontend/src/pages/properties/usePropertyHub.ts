import { useCallback, useEffect, useState } from 'react';
import { propertyHub } from '../../api/propertyHub';
import type { PropertyDetails, Tenancy } from '../../types/propertyHub';

/** Room details and tenancies of one property. Loaded apart from the rest, so a failure leaves the rest usable. */
export function usePropertyHub(propertyId: number) {
  const [details, setDetails] = useState<PropertyDetails | null>(null);
  const [tenancies, setTenancies] = useState<Tenancy[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!Number.isFinite(propertyId)) return;
    setLoading(true);
    try {
      const [savedDetails, savedTenancies] = await Promise.all([propertyHub.details(propertyId), propertyHub.tenancies(propertyId)]);
      setDetails(savedDetails);
      setTenancies(savedTenancies);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { details, tenancies, loading, loadFailed, reload };
}
