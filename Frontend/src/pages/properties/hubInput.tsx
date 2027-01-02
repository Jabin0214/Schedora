import { Checkbox, Input, InputNumber, Select } from 'antd';
import { DateTimePicker } from '../../components/DateTimePicker';
import type { HubField } from './hubFields';

/** The input for one field of a form. */
export const hubInput = ({ kind, label, max, options, clearable }: HubField) => {
  switch (kind) {
    case 'area': return <Input.TextArea autoSize={{ minRows: 2, maxRows: 10 }} />;
    case 'number': return <InputNumber min={0} max={1000} precision={0} style={{ width: '100%' }} />;
    case 'money': return <InputNumber min={0} max={99999999} precision={2} prefix="$" inputMode="decimal" style={{ width: '100%' }} />;
    case 'day': return <DateTimePicker showTime={false} format={['D MMM YYYY', 'D/M/YYYY', 'YYYY-MM-DD']} style={{ width: '100%' }} />;
    case 'select': return <Select options={options} allowClear={clearable} showSearch={clearable ? { optionFilterProp: 'label' } : false} />;
    case 'check': return <Checkbox>{label}</Checkbox>;
    default: return <Input maxLength={max} />;
  }
};
