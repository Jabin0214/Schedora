import React, { useState } from 'react';
import { Alert, Button, Modal, Spin, Upload } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { isAxiosError } from '../../api';
import { propertyHub } from '../../api/propertyHub';
import { modalStyles } from '../../components/modalStyles';
import type { PropertyHubImportResult } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { conflictText, importFailure, IMPORT_LISTS, problemTitle } from './importText';

const Result: React.FC<{ result: PropertyHubImportResult }> = ({ result }) => (
  <>
    <table className="import-counts">
      <thead>
        <tr><th /><th>In file</th><th>New</th><th>Filled in</th><th>Unchanged</th><th>Left out</th></tr>
      </thead>
      <tbody>
        {IMPORT_LISTS.map(([list, label]) => {
          const { total, new: added, filled, unchanged, skipped } = result[list];
          return <tr key={list}><th scope="row">{label}</th><td>{total}</td><td>{added}</td><td>{filled}</td><td>{unchanged}</td><td>{skipped}</td></tr>;
        })}
      </tbody>
    </table>
    {result.conflicts.length > 0 && (
      <details className="import-list">
        <summary>{result.conflicts.length} different from what is saved</summary>
        <p className="hub-form-note">The saved value is kept. Change it by hand where the file is right.</p>
        <ul>
          {result.conflicts.map((conflict, index) => (
            <li key={index}><strong>{problemTitle(conflict)}</strong><div>{conflictText(conflict)}</div></li>
          ))}
        </ul>
      </details>
    )}
    {result.problems.length > 0 && (
      <details className="import-list">
        <summary>{result.problems.length} could not be matched or read</summary>
        <ul>
          {result.problems.map((problem, index) => (
            <li key={index}>
              <strong>{problemTitle(problem)}</strong>
              <div>{problem.reason}{problem.rowSkipped ? ' This row is left out.' : ' The rest of the row is used.'}</div>
            </li>
          ))}
        </ul>
      </details>
    )}
  </>
);

/** Choose a file, look at what would change, then import. Nothing is saved before "Import". */
export const ImportPropertyHubModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<PropertyHubImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const reset = () => {
    setFile(null);
    setResult(null);
    setFailure(null);
  };

  const check = async (chosen: File) => {
    setFile(chosen);
    setFailure(null);
    setBusy(true);
    try {
      setResult(await propertyHub.importFile('preview', chosen));
    } catch (error) {
      reset();
      handleApiError(error, 'The file could not be checked. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!file) return;
    setFailure(null);
    setBusy(true);
    try {
      setResult(await propertyHub.importFile('import', file));
    } catch (error) {
      setFailure(importFailure(isAxiosError(error) ? error.response : undefined));
    } finally {
      setBusy(false);
    }
  };

  const changes = result ? IMPORT_LISTS.reduce((sum, [list]) => sum + result[list].new + result[list].filled, 0) : 0;

  return (
    <Modal
      title="Import buildings, room details and tenancies"
      open
      onCancel={onClose}
      maskClosable={false}
      closable={!busy}
      keyboard={!busy}
      styles={modalStyles}
      footer={result && (
        <div className="modal-footer">
          {result.saved ? <Button type="primary" onClick={onClose}>Close</Button> : (
            <>
              <Button type="text" className="modal-footer-start" onClick={reset} disabled={busy}>Choose another file</Button>
              <Button type="primary" onClick={save} loading={busy} disabled={changes === 0}>{changes === 0 ? 'Nothing to import' : 'Import'}</Button>
            </>
          )}
        </div>
      )}
    >
      <Spin spinning={busy}>
        {!result ? (
          <Upload.Dragger
            accept=".json,application/json"
            maxCount={1}
            showUploadList={false}
            disabled={busy}
            beforeUpload={chosen => { check(chosen); return false; }}
          >
            <p className="ant-upload-drag-icon"><InboxOutlined /></p>
            <p className="ant-upload-text">Choose the JSON file</p>
            <p className="ant-upload-hint">You see what changes before anything is saved.</p>
          </Upload.Dragger>
        ) : (
          <>
            {failure
              ? <Alert type="error" showIcon title={failure} />
              : <Alert
                  type={result.saved ? 'success' : 'info'}
                  showIcon
                  title={result.saved ? 'Imported' : 'Preview. Nothing has been saved yet.'}
                />}
            <p className="hub-form-note">{file?.name}{result.generatedOn && ` · made on ${result.generatedOn}`}</p>
            <Result result={result} />
          </>
        )}
      </Spin>
    </Modal>
  );
};
