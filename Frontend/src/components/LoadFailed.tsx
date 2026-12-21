import React from 'react';
import { Alert, Button } from 'antd';

interface LoadFailedProps {
  /** What could not be loaded, e.g. "tasks". */
  what: string;
  onRetry: () => void;
  loading?: boolean;
}

/** Stays on screen after a failed load, so an empty page is not read as "nothing to do". */
export const LoadFailed: React.FC<LoadFailedProps> = ({ what, onRetry, loading }) => (
  <Alert
    type="error"
    showIcon
    role="alert"
    style={{ marginBottom: 12 }}
    message={`Could not load ${what} — this page may be empty or out of date`}
    action={<Button size="small" onClick={onRetry} loading={loading}>Retry</Button>}
  />
);
