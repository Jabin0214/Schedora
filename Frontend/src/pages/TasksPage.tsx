import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Alert, Button, Dropdown, Form, InputNumber, Modal, Segmented, Spin, message,
} from 'antd';
import { MoreOutlined, PlusOutlined, ReloadOutlined, SyncOutlined } from '@ant-design/icons';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import dayjs from 'dayjs';
import { useTasks } from '../hooks/useTasks';
import { useProperties } from '../hooks/useProperties';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import { InspectionType } from '../types/api';
import type { AiTaskDraftPropertyCandidate, AiTaskDraftResponse, CombinedTask, InspectionRecordDto } from '../types/api';
import { API_ENDPOINTS } from '../config/api';
import { IndTitle } from '../components/shared';
import { DateTimePicker } from '../components/DateTimePicker';
import { modalStyles } from '../components/modalStyles';
import { getSuggestedBillable } from '../utils/billingPolicy';
import { AddTaskModal } from './tasks/AddTaskModal';
import { LoadFailed } from '../components/LoadFailed';
import { DueInspections } from './tasks/DueInspections';
import { TenantEmailModal } from './tasks/TenantEmailModal';
import { TaskDraftBar } from './tasks/TaskDraftBar';
import { TaskDrawer } from './tasks/TaskDrawer';
import { TaskRow } from './tasks/TaskRow';
import { WaitingTasks } from './tasks/WaitingTasks';
import { buildAgenda, findNextVisit, formatPlannedTime } from './tasks/agenda';
import { splitAddress } from '../utils/address';
import type { AgendaSection } from './tasks/agenda';
import { copyText } from '../utils/copyText';
import { USERNAME_KEY } from '../auth/session';
import { defaultExecutionDate } from '../utils/executionDate';
import { clearInspectDraft, hasUnsavedDraft, readInspectDraft } from '../utils/inspectDraft';
import { toRecentYear } from '../utils/typedDate';

const ModalTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontSize: '15px', fontWeight: 600, color: '#37352F' }}>
    {children}
  </span>
);

const readUsername = () => {
  try { return window.localStorage.getItem(USERNAME_KEY) ?? ''; }
  catch { return ''; }
};

type View = 'schedule' | 'arrange' | 'due';

const TasksPage: React.FC = () => {
  const [syncingCalendar,     setSyncingCalendar]     = useState(false);
  const [syncingSheets,       setSyncingSheets]       = useState(false);
  const [submitting,          setSubmitting]          = useState(false);
  const [isModalOpen,         setIsModalOpen]         = useState(false);
  const [recentRecords,       setRecentRecords]       = useState<InspectionRecordDto[]>([]);
  const [recordsLoading,      setRecordsLoading]      = useState(false);
  const [selectedPropertyId,  setSelectedPropertyId]  = useState<number | null>(null);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [completingTask,      setCompletingTask]      = useState<CombinedTask | null>(null);
  const [emailTask,           setEmailTask]           = useState<React.ComponentProps<typeof TenantEmailModal>['task'] | null>(null);
  const [editingTask,         setEditingTask]         = useState<CombinedTask | null>(null);
  const [parkingOpen,         setParkingOpen]         = useState(false);
  const [view,                setView]                = useState<View>(() => new URLSearchParams(window.location.search).get('view') === 'due' ? 'due' : 'schedule');
  const [dueCount,            setDueCount]            = useState<number | null>(null);
  const [aiTaskText,          setAiTaskText]          = useState('');
  const [aiDraftLoading,      setAiDraftLoading]      = useState(false);
  const [isAiDraftApplied,    setIsAiDraftApplied]    = useState(false);
  const [aiDraftCandidates,   setAiDraftCandidates]   = useState<AiTaskDraftPropertyCandidate[]>([]);
  const [aiDraftAddressQuery, setAiDraftAddressQuery] = useState('');

  // Charged/Free as stated in the AI instruction; null lets the billing cycle decide.
  const draftBillableRef  = useRef<boolean | null>(null);
  const recordsRequestRef = useRef(0);

  const [form]         = Form.useForm();
  const [completeForm] = Form.useForm();
  const [modal, modalHolder] = Modal.useModal();

  const {
    tasks,
    loading: tasksLoading,
    loadFailed,
    overdueTasks, todayTasks, tomorrowTasks, upcomingTasks, unscheduledTasks, waitingTasks,
    fetchTasks, createInspectionTask, updateInspectionTask,
    deleteInspectionTask, completeInspectionTask,
  } = useTasks();

  const { properties, loading: propertiesLoading } = useProperties();
  const { types: taskTypes, getType } = useInspectionTypes();
  const loading = tasksLoading || propertiesLoading;
  const syncing = syncingCalendar || syncingSheets;

  const propertyOptions = useMemo(
    () => properties.map(p => ({ value: p.id, label: p.address })),
    [properties]
  );

  const typeOptions = useMemo(
    () => taskTypes.map(t => ({ value: t.id, label: t.name })),
    [taskTypes]
  );

  const selectedProperty = useMemo(
    () => properties.find(p => p.id === selectedPropertyId),
    [properties, selectedPropertyId]
  );

  // ── Handlers ────────────────────────────────────────────────
  const handleSync = useCallback(async (target: 'calendar' | 'sheets') => {
    const setLoading = target === 'calendar' ? setSyncingCalendar : setSyncingSheets;
    setLoading(true);
    try {
      await api.post(`${API_ENDPOINTS.googleSync}/${target}`);
      const label = target === 'calendar' ? 'Google Calendar' : 'Google Sheets';
      message.success(`${label} synced successfully`);
      await fetchTasks();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      message.error(err.response?.data?.message ?? 'Sync failed — check backend logs');
    } finally {
      setLoading(false);
    }
  }, [fetchTasks]);

  const fetchRecentRecords = useCallback(async (propertyId: number) => {
    // Only the latest request may fill the form; a slow reply can belong to another property.
    const requestId = ++recordsRequestRef.current;
    const property = properties.find(p => p.id === propertyId);
    const applyRecords = (records: InspectionRecordDto[]) => {
      setRecentRecords(records.slice(0, 2));
      form.setFieldValue(
        'isBillable',
        draftBillableRef.current ?? getSuggestedBillable(property?.billingPolicy, records),
      );
    };
    setRecordsLoading(true);
    try {
      const res = await api.get<InspectionRecordDto[]>(API_ENDPOINTS.inspectionRecords, {
        params: {
          propertyId,
          startDate: dayjs().subtract(364, 'day').toISOString(),
          endDate: dayjs().toISOString(),
        },
        timeout: 15000,
      });
      if (requestId !== recordsRequestRef.current) return;
      applyRecords(res.data
        .sort((a, b) => dayjs(b.executionDate).valueOf() - dayjs(a.executionDate).valueOf()));
    } catch {
      if (requestId !== recordsRequestRef.current) return;
      applyRecords([]);
      if (draftBillableRef.current === null) {
        message.warning('Could not load past inspections — please check Charged / Free');
      }
    } finally {
      if (requestId === recordsRequestRef.current) setRecordsLoading(false);
    }
  }, [form, properties]);

  const handlePropertyChange = useCallback((propertyId?: number) => {
    setSelectedPropertyId(propertyId ?? null);
    if (propertyId) fetchRecentRecords(propertyId);
    else {
      recordsRequestRef.current += 1;
      setRecordsLoading(false);
      setRecentRecords([]);
      form.setFieldValue('isBillable', false);
    }
  }, [fetchRecentRecords, form]);

  const handleDraftCandidateSelect = useCallback((propertyId: number) => {
    form.setFieldValue('propertyId', propertyId);
    handlePropertyChange(propertyId);
  }, [form, handlePropertyChange]);

  const openAddForProperty = useCallback((propertyId: number, type: number = InspectionType.Routine, day?: string | null) => {
    setAiDraftCandidates([]);
    setAiDraftAddressQuery('');
    setIsAiDraftApplied(false);
    // A day that has passed would only be in the way. Midnight means that the time is still to be chosen.
    const scheduledAt = day && !dayjs(day).isBefore(dayjs(), 'day') ? dayjs(day) : undefined;
    form.setFieldsValue({ propertyId, type, ...(scheduledAt && { scheduledAt }) });
    handlePropertyChange(propertyId);
    setIsModalOpen(true);
  }, [form, handlePropertyChange]);

  // Other pages open a new task with ?add=<property id>, also with &type= and &day=yyyy-MM-dd, and a task with ?edit=<task id>.
  const [searchParams, setSearchParams] = useSearchParams();
  const addPropertyId = Number(searchParams.get('add'));
  const editTaskId = Number(searchParams.get('edit'));
  const addType = searchParams.get('type');
  const addDay = searchParams.get('day');
  useEffect(() => {
    if ((!addPropertyId && !editTaskId) || loading || properties.length === 0) return;
    const task = tasks.find(t => t.id === editTaskId);
    if (task) setEditingTask(task);
    else if (properties.some(p => p.id === addPropertyId)) openAddForProperty(addPropertyId, addType === null ? undefined : Number(addType), addDay);
    setSearchParams({}, { replace: true });
  }, [addDay, addPropertyId, addType, editTaskId, loading, openAddForProperty, properties, setSearchParams, tasks]);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    recordsRequestRef.current += 1;
    draftBillableRef.current = null;
    setRecordsLoading(false);
    setRecentRecords([]);
    setSelectedPropertyId(null);
    setIsAiDraftApplied(false);
    setAiDraftCandidates([]);
    setAiDraftAddressQuery('');
    form.resetFields();
  }, [form]);

  const handleAiTaskDraft = useCallback(async (value?: string) => {
    const text = (value ?? aiTaskText).trim();
    if (!text) {
      message.warning('Enter a task first');
      return;
    }

    setAiDraftLoading(true);
    try {
      const res = await api.post<AiTaskDraftResponse>(API_ENDPOINTS.aiTaskDraft, { text });
      const draft = res.data;
      const propertyId = draft.propertyId ?? undefined;

      draftBillableRef.current = draft.isBillable ?? null;
      setRecentRecords([]);
      setSelectedPropertyId(propertyId ?? null);
      setIsAiDraftApplied(true);
      setAiDraftCandidates(draft.propertyCandidates);
      setAiDraftAddressQuery(draft.addressQuery);
      form.resetFields();
      form.setFieldsValue({
        propertyId,
        type: draft.type,
        isBillable: draft.isBillable ?? undefined,
        scheduledAt: draft.scheduledAt ? dayjs(draft.scheduledAt) : null,
        notes: draft.notes ?? '',
      });
      setIsModalOpen(true);

      if (propertyId) await fetchRecentRecords(propertyId);

      if (draft.propertyCandidates.length === 0) {
        message.warning('Draft filled what it could. Please choose the property.');
      } else if (!propertyId) {
        message.info('Draft filled. Please choose the matching property.');
      } else {
        message.success('Draft filled. Review and add when ready.');
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      message.error(err.response?.data?.message ?? 'AI task draft failed');
    } finally {
      setAiDraftLoading(false);
    }
  }, [aiTaskText, fetchRecentRecords, form]);

  const handleOk = useCallback(async () => {
    if (submitting) return;
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const result = await createInspectionTask({
        propertyId:  values.propertyId,
        type:        values.type,
        isBillable:  values.isBillable ?? false,
        scheduledAt: values.scheduledAt ? values.scheduledAt.toISOString() : undefined,
        waitUntil:   values.waitUntil?.format('YYYY-MM-DD'),
        notes:       values.notes,
      });
      if (result !== null) closeModal();
    } catch {
      // Form validation error
    } finally {
      setSubmitting(false);
    }
  }, [submitting, form, createInspectionTask, closeModal]);

  const closeCompleteModal = useCallback(() => {
    setIsCompleteModalOpen(false);
    setCompletingTask(null);
    setParkingOpen(false);
    completeForm.resetFields();
  }, [completeForm]);

  const openCompleteModal = useCallback((record: CombinedTask) => {
    setCompletingTask(record);
    completeForm.setFieldsValue({
      executionDate: defaultExecutionDate(record.scheduledAt),
    });
    setIsCompleteModalOpen(true);
  }, [completeForm]);

  const handleComplete = useCallback(async () => {
    try {
      const values = await completeForm.validateFields();
      if (!completingTask) return;
      const result = await completeInspectionTask(completingTask.id, {
        executionDate: values.executionDate.toISOString(),
        parkingFee: values.parkingFee ?? undefined,
      });
      if (result !== null) {
        clearInspectDraft(readUsername(), completingTask.id);
        closeCompleteModal();
        setEditingTask(null);
      }
    } catch {
      // Form validation error
    }
  }, [completeForm, completingTask, completeInspectionTask, closeCompleteModal]);

  // ── Row actions ─────────────────────────────────────────────
  const copyTask = useCallback((task: CombinedTask) => {
    copyText(task.scheduledAt
      ? `${dayjs(task.scheduledAt).format('DMMMYYYY')}:${task.propertyAddress}`
      : task.propertyAddress ?? '');
  }, []);

  const confirmDelete = useCallback((task: CombinedTask) => {
    modal.confirm({
      title: 'Delete this task?',
      content: task.propertyAddress,
      okText: 'Delete',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: async () => {
        if (await deleteInspectionTask(task.id)) {
          setEditingTask(current => (current?.id === task.id ? null : current));
        }
      },
    });
  }, [deleteInspectionTask, modal]);

  const agenda = useMemo(
    () => buildAgenda({ overdueTasks, todayTasks, tomorrowTasks, upcomingTasks }),
    [overdueTasks, todayTasks, tomorrowTasks, upcomingTasks],
  );
  const nextVisitId = findNextVisit(todayTasks)?.id;
  const scheduledCount = agenda.reduce((sum, section) => sum + section.tasks.length, 0);

  const renderRow = (task: CombinedTask, kind: AgendaSection['kind'] | 'unscheduled') => (
    <TaskRow
      key={task.id}
      task={task}
      kind={kind}
      type={getType(task.type)}
      isNext={task.id === nextVisitId}
      onOpen={setEditingTask}
      onComplete={openCompleteModal}
      onCopy={copyTask}
      onEmail={setEmailTask}
      onDelete={confirmDelete}
    />
  );

  return (
    <div>
      {/* ── Toolbar ── */}
      <div className="page-toolbar tasks-toolbar">
        <IndTitle>Tasks</IndTitle>
        <TaskDraftBar
          value={aiTaskText}
          loading={aiDraftLoading}
          onChange={setAiTaskText}
          onDraft={handleAiTaskDraft}
        />
        <div className="tasks-toolbar-actions">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setAiDraftCandidates([]);
              setAiDraftAddressQuery('');
              setIsAiDraftApplied(false);
              setIsModalOpen(true);
            }}
          >
            Add Task
          </Button>
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: [
                { key: 'refresh', icon: <ReloadOutlined />, label: 'Refresh' },
                { key: 'calendar', icon: <SyncOutlined />, label: 'Sync Calendar', disabled: syncing },
                { key: 'sheets', icon: <SyncOutlined />, label: 'Sync Sheets', disabled: syncing },
              ],
              onClick: ({ key }) => {
                if (key === 'refresh') fetchTasks();
                else handleSync(key as 'calendar' | 'sheets');
              },
            }}
          >
            <Button icon={<MoreOutlined />} loading={syncing || loading} aria-label="Refresh and sync" />
          </Dropdown>
        </div>
      </div>

      {loadFailed && <LoadFailed what="tasks" onRetry={fetchTasks} loading={tasksLoading} />}

      {/* Phones show one list at a time; wider screens show all three. */}
      <Segmented<View>
        block
        className="tasks-view-switch"
        value={view}
        onChange={setView}
        options={[
          { value: 'schedule', label: `Schedule ${scheduledCount}` },
          { value: 'arrange', label: `To arrange ${unscheduledTasks.length}` },
          { value: 'due', label: `Due ${dueCount ?? ''}` },
        ]}
      />

      <Spin spinning={loading && tasks.length === 0}>
        <div className={`tasks-columns tasks-view-${view}`}>
          <div className="tasks-col tasks-col-schedule">
            {agenda.map(section => (
              <React.Fragment key={section.key}>
                {section.weekLabel && <div className="tasks-week">{section.weekLabel}</div>}
                <section className={`tasks-block tasks-block-${section.kind}`} aria-label={section.title}>
                  <div className="tasks-block-head">
                    <h2>{section.title}</h2>
                    {section.date && <span className="tasks-block-date">{section.date}</span>}
                    {section.tasks.length > 0 && <span className="tasks-count">{section.tasks.length}</span>}
                    {section.kind === 'wrapUp' && <span className="tasks-block-hint">send the report, then Done</span>}
                    {section.kind === 'today' && section.tasks.length > 0 && (
                      <Link className="tasks-block-link" to="/inspect">Open Inspect</Link>
                    )}
                  </div>
                  {section.tasks.length === 0
                    ? <div className="tasks-empty">Nothing planned today</div>
                    : section.tasks.map(task => renderRow(task, section.kind))}
                </section>
              </React.Fragment>
            ))}
          </div>

          <div className="tasks-col tasks-col-side">
            <section className="tasks-block tasks-block-arrange" aria-label="To arrange">
              <div className="tasks-block-head">
                <h2>To arrange</h2>
                <span className="tasks-count">{unscheduledTasks.length}</span>
                <span className="tasks-block-hint">no time yet</span>
              </div>
              {unscheduledTasks.length === 0
                ? <div className="tasks-empty">{waitingTasks.length > 0 ? 'Nothing to arrange now' : 'Every task has a time'}</div>
                : unscheduledTasks.map(task => renderRow(task, 'unscheduled'))}
              <WaitingTasks tasks={waitingTasks} renderRow={task => renderRow(task, 'unscheduled')} />
            </section>
            <div className="tasks-due">
              <DueInspections
                tasks={tasks}
                onAddTask={openAddForProperty}
                onEmail={item => setEmailTask({
                  propertyId: item.propertyId,
                  propertyAddress: item.address,
                  type: InspectionType.Routine,
                })}
                onCount={setDueCount}
              />
            </div>
          </div>
        </div>
      </Spin>

      {editingTask && (
        <TaskDrawer
          key={editingTask.id}
          task={editingTask}
          tasks={tasks}
          properties={properties}
          propertyOptions={propertyOptions}
          typeOptions={typeOptions}
          onSave={updateInspectionTask}
          onClose={() => setEditingTask(null)}
          onComplete={openCompleteModal}
          onEmail={setEmailTask}
          onDelete={confirmDelete}
        />
      )}

      {modalHolder}

      <AddTaskModal
        open={isModalOpen}
        submitting={submitting}
        form={form}
        tasks={tasks}
        propertyOptions={propertyOptions}
        typeOptions={typeOptions}
        selectedProperty={selectedProperty}
        selectedPropertyId={selectedPropertyId}
        recentRecords={recentRecords}
        recordsLoading={recordsLoading}
        isAiDraftApplied={isAiDraftApplied}
        aiDraftCandidates={aiDraftCandidates}
        aiDraftAddressQuery={aiDraftAddressQuery}
        getType={getType}
        onOk={handleOk}
        onCancel={closeModal}
        onPropertyChange={handlePropertyChange}
        onDraftCandidateSelect={handleDraftCandidateSelect}
      />

      {emailTask && <TenantEmailModal task={emailTask} onClose={() => setEmailTask(null)} />}

      {/* ── Complete task modal ── */}
      <Modal title={<ModalTitle>Complete Task</ModalTitle>} open={isCompleteModalOpen} onOk={handleComplete}
        onCancel={closeCompleteModal} okText="Confirm" cancelText="Cancel" destroyOnHidden width={400} styles={modalStyles}>
        {completingTask && (
          <div className="complete-visit">
            <strong>{splitAddress(completingTask.propertyAddress).street}</strong>
            <div className="due-meta">{[getType(completingTask.type)?.name, formatPlannedTime(completingTask)].filter(Boolean).join(' · ')}</div>
          </div>
        )}
        {completingTask && hasUnsavedDraft(readInspectDraft(readUsername(), completingTask.id), completingTask.notes ?? '') && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            title="Inspect 里还有没保存的草稿"
            description={<>完成后草稿会被清掉。<Link to={`/inspect?task=${completingTask.id}`}>先去 Inspect 看看</Link></>}
          />
        )}
        <Form form={completeForm} layout="vertical">
          <Form.Item name="executionDate" label="Execution Date" normalize={value => toRecentYear(value)} rules={[{ required: true, message: 'Please select a date' }]}>
            <DateTimePicker format={['YYYY-MM-DD HH:mm', 'MM/DD HH:mm', 'MM/DD ha', 'MM/DD h:mma', 'M/D ha', 'M/D HH:mm']} style={{ width: '100%' }} placeholder="03/02 10am" />
          </Form.Item>
          {parkingOpen ? (
            <Form.Item name="parkingFee" label="Parking Fee">
              <InputNumber min={0} precision={2} prefix="$" placeholder="0.00" autoFocus style={{ width: '100%' }} />
            </Form.Item>
          ) : (
            <Button type="link" style={{ padding: 0 }} onClick={() => setParkingOpen(true)}>Add parking fee</Button>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default TasksPage;
