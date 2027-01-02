import React, { useState } from 'react';
import { Alert, Button, Checkbox, Modal, Space, Spin, Tag, Upload } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import api from '../../api';
import { modalStyles } from '../../components/modalStyles';
import { API_ENDPOINTS } from '../../config/api';
import type { TenantContactImportResponse } from '../../types/api';
import { handleApiError } from '../../utils/errorHandler';

interface ImportContactsModalProps {
  onClose: () => void;
  onImported: (result: TenantContactImportResponse) => void;
}

const post = (path: string, formData: FormData) => api.post<TenantContactImportResponse>(
  `${API_ENDPOINTS.tenantContacts}/${path}`,
  formData,
  { headers: { 'Content-Type': 'multipart/form-data' } },
);

const toFormData = (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  return formData;
};

/** Choose a file, look at what would change, then apply. Nothing is saved before "Apply". */
export const ImportContactsModal: React.FC<ImportContactsModalProps> = ({ onClose, onImported }) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewResult, setPreviewResult] = useState<TenantContactImportResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Old contacts ticked for removal. Nothing is ticked until the user does it.
  const [removeIds, setRemoveIds] = useState<number[]>([]);

  const reset = () => {
    setFile(null);
    setPreviewResult(null);
    setRemoveIds([]);
  };

  const check = async (chosen: File) => {
    setFile(chosen);
    setChecking(true);
    try {
      setPreviewResult((await post('preview', toFormData(chosen))).data);
    } catch (error) {
      reset();
      handleApiError(error, 'CSV check failed');
    } finally {
      setChecking(false);
    }
  };

  const apply = async () => {
    if (!file) return;
    const formData = toFormData(file);
    removeIds.forEach(id => formData.append('removeContactIds', String(id)));
    setUploading(true);
    try {
      onImported((await post('import', formData)).data);
    } catch (error) {
      handleApiError(error, 'Import failed');
    } finally {
      setUploading(false);
    }
  };

  const previewUnmatched = previewResult?.unmatched.slice(0, 8) ?? [];

  return (
    <Modal
      title="Import tenant contacts"
      open
      onCancel={onClose}
      maskClosable={false}
      styles={modalStyles}
      footer={previewResult && (
        <div className="modal-footer">
          <Button type="text" className="modal-footer-start" onClick={reset} disabled={uploading}>Choose another file</Button>
          <Button type="primary" onClick={apply} loading={uploading}>
            {removeIds.length > 0 ? `Apply, remove ${removeIds.length} old` : 'Apply'}
          </Button>
        </div>
      )}
    >
      <Spin spinning={checking}>
        {!previewResult ? (
          <Upload.Dragger
            accept=".csv,text/csv"
            maxCount={1}
            showUploadList={false}
            disabled={checking}
            beforeUpload={chosen => { check(chosen); return false; }}
          >
            <p className="ant-upload-drag-icon"><InboxOutlined /></p>
            <p className="ant-upload-text">Choose the tenant CSV file</p>
            <p className="ant-upload-hint">You see what changes before anything is saved.</p>
          </Upload.Dragger>
        ) : (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <div className="due-meta">{file?.name}</div>
            <Space size={6} wrap>
              <Tag color="blue">{previewResult.matchedProperties} properties matched</Tag>
              <Tag color="green">{previewResult.matchedRows} contact rows ready</Tag>
              <Tag>{previewResult.namedRows} with a tenant name</Tag>
              <Tag color="cyan">{previewResult.newOrChangedRows} new/changed</Tag>
              <Tag>{previewResult.unchangedRows} unchanged</Tag>
              <Tag>{previewResult.existingRowsToReplace} existing will be replaced</Tag>
              <Tag color={previewResult.unmatchedRows > 0 ? 'gold' : 'default'}>
                {previewResult.unmatchedRows} unmatched
              </Tag>
            </Space>
            <Alert
              type={previewResult.unmatchedRows > 0 ? 'warning' : 'success'}
              showIcon
              title="Safe matches only"
              description={
                previewUnmatched.length > 0
                  ? previewUnmatched.map(row => row.leaseDateEnded ? `${row.sourceAddress} (${row.leaseDateEnded})` : row.sourceAddress).join(' · ')
                  : 'All contact rows with phone or email can be matched to properties.'
              }
            />
            {previewResult.lostTenants.length > 0 && (
              <Alert
                type="warning"
                showIcon
                title={`Names you set that will be lost (${previewResult.lostTenants.length})`}
                description={
                  <>
                    <div>The CSV has no row that clearly has the same phone or email.</div>
                    {previewResult.lostTenants.map(contact => (
                      <div key={contact.id}>{[contact.tenant, contact.phone, contact.email, contact.propertyAddress].filter(Boolean).join(' · ')}</div>
                    ))}
                  </>
                }
              />
            )}
            {previewResult.oldContacts.length > 0 && (
              <div>
                <div style={{ fontWeight: 600 }}>Old contacts ({previewResult.oldContacts.length})</div>
                <div style={{ color: '#787774', fontSize: 13, marginBottom: 8 }}>
                  The CSV lists these properties without a phone or email, so the tenant may have left. Tick the contacts to remove. The rest stay.
                </div>
                <Checkbox.Group
                  value={removeIds}
                  onChange={ids => setRemoveIds(ids)}
                  style={{ display: 'flex', flexDirection: 'column', flexWrap: 'nowrap', gap: 10, maxHeight: 260, overflowY: 'auto' }}
                >
                  {previewResult.oldContacts.map(contact => (
                    <Checkbox key={contact.id} value={contact.id}>
                      <div style={{ fontWeight: 600 }}>{contact.propertyAddress}</div>
                      <div style={{ color: '#787774', fontSize: 13, overflowWrap: 'anywhere' }}>
                        {[contact.tenant, contact.phone, contact.email, contact.leaseDateEnded && `Lease end ${contact.leaseDateEnded}`].filter(Boolean).join(' · ')}
                      </div>
                    </Checkbox>
                  ))}
                </Checkbox.Group>
              </div>
            )}
          </Space>
        )}
      </Spin>
    </Modal>
  );
};
