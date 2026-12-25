import React from 'react';
import { Button } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';

export const RefreshButton: React.FC<{ loading: boolean; onClick: () => void }> = ({ loading, onClick }) => (
  <Button type="text" icon={<ReloadOutlined />} aria-label="Refresh" title="Refresh" loading={loading} onClick={onClick} />
);
