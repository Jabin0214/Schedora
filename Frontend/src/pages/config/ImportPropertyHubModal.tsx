import React, { useState } from 'react';
import { Alert, Button, Checkbox, Modal, Spin, Upload } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { isAxiosError } from '../../api';
import { propertyHub } from '../../api/propertyHub';
import { modalStyles } from '../../components/modalStyles';
import type { PropertyHubImportConflict, PropertyHubImportResult } from '../../types/propertyHub';
import { handleApiError } from '../../utils/errorHandler';
import { conflictFields, differingPart, fieldLabel, importFailure, IMPORT_LISTS, problemTitle, valueText } from './importText';

interface ConflictsProps {
  conflicts: PropertyHubImportConflict[];
  /** The ones for which the value in the file is saved. Not given once the import is done. */
  taken?: Set<PropertyHubImportConflict>;
  onChange?: (taken: Set<PropertyHubImportConflict>) => void;
}

const Conflicts: React.FC<ConflictsProps> = ({ conflicts, taken, onChange }) => {
  const set = (changed: PropertyHubImportConflict[], isTaken: boolean) => {
    const next = new Set(taken);
    for (const conflict of changed) {
      if (isTaken) next.add(conflict);
      else next.delete(conflict);
    }
    onChange?.(next);
  };
  const values = (conflict: PropertyHubImportConflict) => (
    <>
      <div>Saved: {valueText(differingPart(conflict.saved, conflict.inFile), conflict.savedSource, conflict.savedVerifiedOn)}</div>
      <div>In the file: {valueText(differingPart(conflict.inFile, conflict.saved), conflict.inFileSource, conflict.inFileVerifiedOn)}</div>
      {conflict.changedSincePreview && <div className="import-changed">Changed since the preview, so not replaced</div>}
    </>
  );
  return (
    <details className="import-list">
      <summary>{conflicts.length} different from what is saved</summary>
      <p className="hub-form-note">
        {taken
          ? 'The saved value is kept unless you tick it. A ticked value brings its source and checked date along.'
          : 'The saved value was kept.'}
      </p>
      {taken && (
        <div className="import-fields" role="group" aria-label="Use the file for a whole field">
          {conflictFields(conflicts).map(({ field, count }) => {
            const same = conflicts.filter(conflict => conflict.field === field);
            const ticked = same.filter(conflict => taken.has(conflict)).length;
            return (
              <Checkbox
                key={field}
                checked={ticked === count}
                indeterminate={ticked > 0 && ticked < count}
                onChange={event => set(same, event.target.checked)}
              >
                All {fieldLabel(field).toLowerCase()} ({count})
              </Checkbox>
            );
          })}
        </div>
      )}
      <ul>
        {conflicts.map((conflict, index) => {
          const title = <strong>{problemTitle(conflict)} · {fieldLabel(conflict.field)}</strong>;
          return (
            <li key={index}>
              {taken
                ? <Checkbox checked={taken.has(conflict)} onChange={event => set([conflict], event.target.checked)}>{title}{values(conflict)}</Checkbox>
                : <>{title}{values(conflict)}</>}
            </li>
          );
        })}
      </ul>
    </details>
  );
};

const Result: React.FC<{ result: PropertyHubImportResult } & Pick<ConflictsProps, 'taken' | 'onChange'>> = ({ result, taken, onChange }) => (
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
    {result.conflicts.length > 0 && <Conflicts conflicts={result.conflicts} taken={taken} onChange={onChange} />}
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
  const [taken, setTaken] = useState<Set<PropertyHubImportConflict>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const reset = () => {
    setFile(null);
    setResult(null);
    setTaken(new Set());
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
      setResult(await propertyHub.importFile('import', file, [...taken]));
    } catch (error) {
      setFailure(importFailure(isAxiosError(error) ? error.response : undefined));
    } finally {
      setBusy(false);
    }
  };

  const changes = result ? IMPORT_LISTS.reduce((sum, [list]) => sum + result[list].new + result[list].filled, 0) + taken.size : 0;
  const outdated = result?.saved ? result.conflicts.filter(conflict => conflict.changedSincePreview).length : 0;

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
              <Button type="primary" onClick={save} disabled={busy || changes === 0}>{changes === 0 ? 'Nothing to import' : 'Import'}</Button>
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
                  title={result.saved ? `Imported${result.taken > 0 ? `. Values replaced: ${result.taken}` : ''}` : 'Preview. Nothing has been saved yet.'}
                />}
            {outdated > 0 && (
              <Alert
                type="warning"
                showIcon
                title={`Ticked but not replaced: ${outdated}. Someone has changed these records since the preview. Import the file again to look at them.`}
              />
            )}
            <p className="hub-form-note">{file?.name}{result.generatedOn && ` · made on ${result.generatedOn}`}</p>
            <Result result={result} taken={result.saved ? undefined : taken} onChange={setTaken} />
          </>
        )}
      </Spin>
    </Modal>
  );
};
