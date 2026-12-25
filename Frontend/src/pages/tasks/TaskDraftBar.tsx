import React from 'react';
import { Button, Input } from 'antd';
import { ThunderboltOutlined } from '@ant-design/icons';

const { Search } = Input;

interface TaskDraftBarProps {
  value: string;
  loading: boolean;
  onChange: (value: string) => void;
  onDraft: (value?: string) => void;
}

export const TaskDraftBar: React.FC<TaskDraftBarProps> = ({
  value,
  loading,
  onChange,
  onDraft,
}) => (
  <div className="tasks-draft">
    <Search
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onSearch={onDraft}
      loading={loading}
      enterButton={<Button icon={<ThunderboltOutlined />} loading={loading}>Draft</Button>}
      placeholder="Try: tomorrow 3pm routine for queen street, free, bring keys"
      allowClear
    />
  </div>
);
