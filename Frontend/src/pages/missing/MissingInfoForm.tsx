import React, { useRef, useState } from 'react';
import { Button, Checkbox, Form, Modal, message } from 'antd';
import { Link } from 'react-router-dom';
import { isAxiosError } from '../../api';
import { propertyHub } from '../../api/propertyHub';
import { modalStyles } from '../../components/modalStyles';
import type { Building, BuildingUpdate, MissingInfo, PropertyDetailsUpdate, TenancyInput } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { sayNoChanges } from '../../utils/sayNoChanges';
import { toSaved } from '../properties/hubFields';
import { hubInput } from '../properties/hubInput';
import { fieldsOf, missingChanges } from './missingInfo';

interface MissingInfoFormProps {
  entry: MissingInfo;
  /** Only this field, or everything that is missing. */
  field: string | null;
  buildings: Building[];
  /** For example "3 of 12". */
  position: string;
  onNext: () => void;
  onSaved: () => void;
  /** Someone else has changed the record. */
  onOutdated: () => void;
  onClose: () => void;
}

const save = ({ kind, id, updatedAt }: MissingInfo, changes: object) =>
  kind === 'Building' ? propertyHub.updateBuilding(id, changes as BuildingUpdate, updatedAt)
    : kind === 'Property' ? propertyHub.updateDetails(id, changes as PropertyDetailsUpdate, updatedAt)
      : propertyHub.updateTenancy(id, changes as TenancyInput, updatedAt);

/** Fills what one record is missing, then goes on to the next one. Give it the key of the entry. */
export const MissingInfoForm: React.FC<MissingInfoFormProps> = ({ entry, field, buildings, position, onNext, onSaved, onOutdated, onClose }) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const isSaving = useRef(false);
  const [notApplicable, setNotApplicable] = useState(entry.notApplicable);
  const empty = [...entry.missing, ...entry.notApplicable];
  const fields = fieldsOf(entry.kind, buildings).filter(({ name }) => field ? name === field : empty.includes(name));

  const handleSave = async (entered: Record<string, unknown>) => {
    if (isSaving.current) return;
    isSaving.current = true;
    setSubmitting(true);
    try {
      const values = Object.fromEntries(Object.entries(entered).map(([name, value]) => [name, toSaved(value)]));
      const changes = missingChanges(entry, fields.map(f => f.name), values, notApplicable);
      if (changes) {
        await save(entry, changes);
        message.success('Saved');
        onSaved();
      } else {
        sayNoChanges();
      }
      onNext();
    } catch (error) {
      if (!isAxiosError(error)) return;
      handleApiError(error, 'Not saved. Check the connection and try again.');
      if (error.response?.status === 409) onOutdated();
    } finally {
      isSaving.current = false;
      setSubmitting(false);
    }
  };

  const toggle = (name: string, isMarked: boolean) =>
    setNotApplicable(current => isMarked ? [...current, name] : current.filter(other => other !== name));
  const page = entry.kind === 'Building' ? `/buildings/${entry.id}` : `/properties/${entry.propertyId}`;

  return (
    <Modal
      title={entry.title}
      open
      onCancel={onClose}
      maskClosable={false}
      styles={modalStyles}
      footer={
        <div className="modal-footer">
          <Button onClick={onNext} disabled={submitting}>Skip</Button>
          <Button type="primary" htmlType="submit" form="missing-info" disabled={submitting}>Save & next</Button>
        </div>
      }
    >
      <p className="hub-form-note">
        {[position, entry.detail].filter(Boolean).join(' · ')} · <Link to={page}>Open page</Link>
      </p>
      <Form id="missing-info" form={form} layout="vertical" onFinish={handleSave}>
        {fields.map((item, index) => (
          <div className="missing-field" key={item.name}>
            <Form.Item name={item.name} label={item.label} extra={item.extra}>
              {React.cloneElement(hubInput(item), { disabled: notApplicable.includes(item.name), autoFocus: index === 0 })}
            </Form.Item>
            <Checkbox checked={notApplicable.includes(item.name)} onChange={event => toggle(item.name, event.target.checked)}>
              {item.name === 'endDate' ? 'Periodic, no end date' : 'Not applicable'}
            </Checkbox>
          </div>
        ))}
      </Form>
    </Modal>
  );
};
