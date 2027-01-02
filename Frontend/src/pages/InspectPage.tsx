import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Modal, Space, Tag, Typography, Spin, Empty, Input, message, Form, InputNumber } from 'antd';
import { CheckCircleOutlined, CopyOutlined, DownOutlined, EnvironmentOutlined, PhoneOutlined, RobotOutlined, SwapOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import api from '../api';
import dayjs from 'dayjs';
import { DateTimePicker } from '../components/DateTimePicker';
import { LoadFailed } from '../components/LoadFailed';
import { RefreshButton } from '../components/RefreshButton';
import { IndTitle } from '../components/shared';
import { splitAddress } from '../utils/address';
import { findNextVisit, formatTime } from './tasks/agenda';
import { useTasks } from '../hooks/useTasks';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import { useTemplates } from '../hooks/useTemplates';
import { API_ENDPOINTS } from '../config/api';
import { formatInspectionTemplateForCopy } from '../utils/inspectionTextFormat';
import { USERNAME_KEY } from '../auth/session';
import { clearInspectDraft, hasUnsavedDraft, readInspectDraft, writeInspectDraft } from '../utils/inspectDraft';
import type { InspectDraft } from '../utils/inspectDraft';
import { getInspectionRecord, hasInspectionRecord, withInspectionRecord } from '../utils/inspectionRecordNotes';
import { defaultExecutionDate } from '../utils/executionDate';
import { matchTemplate } from '../utils/matchTemplate';
import { buildDirectionsLink } from '../utils/tenantPhone';
import { AccessDetails } from './inspect/AccessDetails';
import { TenantContactModal } from './inspect/TenantContactModal';
import { toRecentYear } from '../utils/typedDate';
import type {
  AiInspectionPolishResponse,
  CombinedTask,
  InspectionTaskDto,
  InspectionTaskUpdateRequest,
  TaskCompletionRequest,
} from '../types/api';

const { Text } = Typography;

interface InspectCardProps {
  task: CombinedTask;
  isPast: boolean;
  /** Only one card is open, so that the page stays short on a phone. */
  isOpen: boolean;
  onToggle: () => void;
  typeName: string;
  typeColor?: string;
  templateOptions: Array<{ id: number; name: string; text: string }>;
  templateLoading: boolean;
  templateError: unknown;
  onComplete: (id: number, data: TaskCompletionRequest) => Promise<unknown>;
}

const InspectCard: React.FC<InspectCardProps> = ({
  task,
  isPast,
  isOpen,
  onToggle,
  typeName,
  typeColor,
  templateOptions,
  templateLoading,
  templateError,
  onComplete,
}) => {
  const [completeForm] = Form.useForm();
  const [savedNotes, setSavedNotes] = useState<string>(task.notes ?? '');
  const [loadedNotes, setLoadedNotes] = useState(task.notes);
  if (task.notes !== loadedNotes) {
    // The list was reloaded with notes changed elsewhere.
    setLoadedNotes(task.notes);
    setSavedNotes(task.notes ?? '');
  }
  const [username] = useState(() => {
    try { return window.localStorage.getItem(USERNAME_KEY) ?? ''; }
    catch { return ''; }
  });
  const [draft, setDraft] = useState(() => readInspectDraft(username, task.id));
  const draftRef = useRef(draft);
  const completedRef = useRef(false);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const { tenantNotes, landlordNotes, aiResult } = draft;
  const updateDraft = (patch: Partial<InspectDraft>) => {
    // An AI reply can arrive after the task is done; do not bring its draft back.
    if (completedRef.current) return;
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    setDraftSaveFailed(!writeInspectDraft(username, task.id, next));
  };
  const [aiLoading, setAiLoading] = useState<'full' | 'generalOnly' | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [insertLoading, setInsertLoading] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completeLoading, setCompleteLoading] = useState(false);
  const copy = async (label: string, text: string) => {
    if (!text.trim()) {
      message.warning('内容为空');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      message.success(`${label} 已复制`);
    } catch {
      message.error('复制失败');
    }
  };

  const handleAiPolish = async (outputMode: 'full' | 'generalOnly' = 'full') => {
    if (![tenantNotes, landlordNotes].some(value => value.trim().length >= 2)) {
      message.warning('先输入一些检查备注');
      return;
    }
    setAiLoading(outputMode);
    try {
      const res = await api.post<AiInspectionPolishResponse>(API_ENDPOINTS.aiInspectionPolish, {
        address: task.propertyAddress,
        inspectionType: typeName,
        notes: '',
        tenantNotes: tenantNotes.trim(),
        landlordNotes: landlordNotes.trim(),
        isBillable: task.isBillable ?? false,
        outputMode,
      });
      updateDraft({ aiResult: res.data });
      setAiOpen(true);
    } catch {
      message.error('AI 整理失败，请检查后端 AI 配置');
    } finally {
      setAiLoading(null);
    }
  };

  const copyTemplate = (name: string, text: string) => {
    if (templateLoading) {
      message.info('Template 加载中');
      return;
    }
    if (templateError) {
      message.error('Template 加载失败');
      return;
    }
    copy(`${name} Template`, formatInspectionTemplateForCopy(text));
  };

  const hasRecord = hasInspectionRecord(savedNotes);
  const copyNotes = () => {
    copy(hasRecord ? '检查记录' : '备注', getInspectionRecord(savedNotes));
  };

  const openComplete = () => {
    completeForm.setFieldsValue({
      executionDate: defaultExecutionDate(task.scheduledAt),
      parkingFee: undefined,
    });
    setCompleteOpen(true);
  };

  const handleComplete = async () => {
    const values = await completeForm.validateFields();
    setCompleteLoading(true);
    try {
      const result = await onComplete(task.id, {
        executionDate: values.executionDate.toISOString(),
        parkingFee: values.parkingFee ?? undefined,
      });
      if (result !== null) {
        completedRef.current = true;
        clearInspectDraft(username, task.id);
        setCompleteOpen(false);
        completeForm.resetFields();
      }
    } finally {
      setCompleteLoading(false);
    }
  };

  const insertGeneralIntoNotes = async () => {
    if (!aiResult?.englishGeneralText) return;
    setInsertLoading(true);
    try {
      // This page can stay open for hours. Saving replaces the whole task, so start from its
      // latest version, or a time or note changed elsewhere would go back to the old one.
      const tasks = await api.get<InspectionTaskDto[]>(API_ENDPOINTS.inspectionTasks, { params: { includeInactive: true } });
      const latest = tasks.data.find(t => t.id === task.id);
      if (!latest) {
        message.error('这个任务已完成或已删除，检查记录没有保存。可以先复制下面的内容');
        return;
      }
      const nextNotes = withInspectionRecord(latest.notes ?? '', aiResult.englishGeneralText);
      const payload: InspectionTaskUpdateRequest = {
        propertyId: latest.propertyId,
        scheduledAt: latest.scheduledAt,
        notes: nextNotes,
        type: latest.type,
        isBillable: latest.isBillable,
      };
      await api.put(`${API_ENDPOINTS.inspectionTasks}/${task.id}`, payload);
      setSavedNotes(nextNotes);
      setAiOpen(false);
      message.success('检查记录已保存');
    } catch {
      message.error('检查记录保存失败，请重试');
    } finally {
      setInsertLoading(false);
    }
  };

  const { street, area } = splitAddress(task.propertyAddress);
  const hasDraft = Boolean(tenantNotes.trim() || landlordNotes.trim() || aiResult);
  // Done clears the draft, so an unsaved one is pointed out first.
  const isUnsaved = hasUnsavedDraft(draft, savedNotes);
  const ownTemplate = matchTemplate(templateOptions, task.type, typeName);
  const templates = ownTemplate
    ? [ownTemplate, ...templateOptions.filter(template => template !== ownTemplate)]
    : templateOptions;

  const aiTextBlock = (label: string, text: string) => (
    <div className="inspect-ai-block">
      <div className="inspect-ai-block-header">
        <Text strong style={{ fontSize: 13 }}>{label}</Text>
        <Button className="inspect-copy-button" size="small" icon={<CopyOutlined />} onClick={() => copy(label, text)}>
          复制
        </Button>
      </div>
      <div className="inspect-ai-text">
        {text || <Text type="secondary">（无内容）</Text>}
      </div>
    </div>
  );

  return (
    <Card size="small" className="inspect-card" id={`inspect-task-${task.id}`}>
      <button type="button" className="inspect-card-head" aria-expanded={isOpen} onClick={onToggle}>
        <span className="inspect-card-time">
          {isPast && <span className="task-time-day">{dayjs(task.scheduledAt).format('D MMM')}</span>}
          {formatTime(task.scheduledAt)}
        </span>
        <span className="inspect-card-title">
          <span className="inspect-address">{street}</span>
          {area && <span className="task-area">{area}</span>}
          <span className="inspect-card-meta">
            <Tag color={typeColor}>{typeName}</Tag>
            <Tag color={task.isBillable ? 'gold' : undefined}>{task.isBillable ? 'Charged' : 'Free'}</Tag>
            {!isOpen && hasDraft && <span>有草稿</span>}
            {!isOpen && savedNotes.trim() && <span>有备注</span>}
          </span>
        </span>
        <DownOutlined className="inspect-card-arrow" />
      </button>
      <div className="inspect-card-body" hidden={!isOpen}>
      <div className="inspect-quick-actions">
        {task.propertyAddress && (
          <Button icon={<EnvironmentOutlined />} href={buildDirectionsLink(task.propertyAddress)} target="_blank" rel="noreferrer">
            导航
          </Button>
        )}
        {task.propertyId != null && (
          <Button icon={<PhoneOutlined />} onClick={() => setContactOpen(true)}>联系租客</Button>
        )}
        {task.propertyAddress && (
          <Button icon={<CopyOutlined />} onClick={() => copy('地址', task.propertyAddress ?? '')}>复制地址</Button>
        )}
      </div>
      {contactOpen && task.propertyId != null && (
        <TenantContactModal
          propertyId={task.propertyId}
          address={task.propertyAddress ?? ''}
          onClose={() => setContactOpen(false)}
        />
      )}
      {task.propertyId != null && <AccessDetails key={task.propertyId} propertyId={task.propertyId} />}
      {savedNotes.trim() && (
        <div className="inspect-saved-notes">
          <div className="inspect-saved-notes-head">
            <Text type="secondary">{hasRecord ? '备注和检查记录' : '备注'}</Text>
            <Button size="small" icon={<CopyOutlined />} onClick={copyNotes}>{hasRecord ? '复制检查记录' : '复制备注'}</Button>
          </div>
          <div className="inspect-saved-notes-text">{savedNotes}</div>
        </div>
      )}
      {templates.length > 0 && (
        <div className="inspect-step">
          <div className="inspect-step-title">没有问题，直接用模板</div>
          <div className="inspect-quick-actions">
            {templates.map(template => (
              <Button
                key={template.id}
                type={template === ownTemplate ? 'primary' : 'default'}
                ghost={template === ownTemplate}
                icon={<CopyOutlined />}
                onClick={() => copyTemplate(template.name, template.text)}
              >
                复制{template.name}模板
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="inspect-step">
      <div className="inspect-step-title">有问题，写下来让 AI 整理</div>
      <div className="inspect-audience-notes">
        <label>
          给租客
          <Input.TextArea
            value={tenantNotes}
            onChange={event => updateDraft({ tenantNotes: event.target.value })}
            autoSize={{ minRows: 2, maxRows: 8 }}
            maxLength={1200}
            placeholder="填写要告知租客的事项或需要租客做的事"
          />
        </label>
        <label>
          给房东
          <Input.TextArea
            value={landlordNotes}
            onChange={event => updateDraft({ landlordNotes: event.target.value })}
            autoSize={{ minRows: 2, maxRows: 8 }}
            maxLength={1200}
            placeholder="填写要向房东汇报的事项"
          />
        </label>
      </div>
      <Text type={draftSaveFailed ? 'danger' : 'secondary'} style={{ fontSize: 12 }} role="status">
        {draftSaveFailed ? '自动保存失败，当前浏览器无法保存草稿，请先复制备份' : '草稿自动保存在此浏览器，刷新后可恢复'}
      </Text>
      <div className="inspect-actions">
        <Space className="inspect-primary-actions" size={8}>
        {aiResult && (
          <Button className="inspect-action-button" onClick={() => setAiOpen(true)}>
            查看 AI 结果
          </Button>
        )}
        <Button
          className="inspect-action-button"
          size="middle"
          icon={<RobotOutlined />}
          loading={aiLoading === 'generalOnly'}
          disabled={aiLoading === 'full'}
          onClick={() => handleAiPolish('generalOnly')}
        >
          只写检查记录
        </Button>
        <Button
          className="inspect-action-button"
          size="middle"
          icon={<RobotOutlined />}
          loading={aiLoading === 'full'}
          disabled={aiLoading === 'generalOnly'}
          onClick={() => handleAiPolish('full')}
        >
          记录 + 租客 + 房东
        </Button>
        </Space>
      </div>
      {aiResult?.summary && <Text type="secondary" className="inspect-ai-summary">{aiResult.summary}</Text>}
      </div>
      <div className="inspect-done">
        <Button className="inspect-action-button" type="primary" icon={<CheckCircleOutlined />} onClick={openComplete}>Done</Button>
      </div>
      </div>
      <Modal
        open={completeOpen}
        title="Complete Task"
        onCancel={() => setCompleteOpen(false)}
        onOk={handleComplete}
        confirmLoading={completeLoading}
        okText="Confirm"
        cancelText="Cancel"
        destroyOnHidden
      >
        {isUnsaved && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            title={aiResult ? 'AI 整理的检查记录还没有保存' : '写好的内容还没有整理成检查记录'}
            description="完成后草稿会被清掉，不会出现在 History 里。"
            action={aiResult?.englishGeneralText && (
              <Button size="small" loading={insertLoading} onClick={insertGeneralIntoNotes}>保存检查记录</Button>
            )}
          />
        )}
        <Form form={completeForm} layout="vertical">
          <Form.Item name="executionDate" label="Execution Date" normalize={value => toRecentYear(value)} rules={[{ required: true, message: 'Please select a date' }]}>
            <DateTimePicker
              format={['YYYY-MM-DD HH:mm', 'MM/DD HH:mm', 'MM/DD ha', 'MM/DD h:mma', 'M/D ha', 'M/D HH:mm']}
              style={{ width: '100%' }}
              placeholder="03/02 10am"
            />
          </Form.Item>
          <Form.Item name="parkingFee" label="Parking Fee (optional)">
            <InputNumber min={0} precision={2} prefix="$" placeholder="0.00" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        open={aiOpen && aiResult !== null}
        title="AI 正式话术"
        className="inspect-ai-modal"
        onCancel={() => setAiOpen(false)}
        width={760}
        footer={
          <Space className="inspect-ai-footer">
            <Button onClick={() => setAiOpen(false)}>关闭</Button>
            <Button
              type="primary"
              icon={<SwapOutlined />}
              loading={insertLoading}
              onClick={insertGeneralIntoNotes}
            >
              保存检查记录
            </Button>
          </Space>
        }
      >
        {aiResult && (
          <>
            {aiTextBlock('English General（正式记录）', aiResult.englishGeneralText)}
            {(aiResult.englishTenantText || aiResult.englishLandlordText || aiResult.chineseReferenceText) && (
              <>
                {aiTextBlock('English Tenant（发给房客）', aiResult.englishTenantText)}
                {aiTextBlock('English Landlord（发给房东）', aiResult.englishLandlordText)}
                <div className="inspect-ai-reference">
                  <Text strong style={{ fontSize: 13 }}>中文参考（仅校对）</Text>
                  <div className="inspect-ai-reference-text">
                    {aiResult.chineseReferenceText || <Text type="secondary">（无内容）</Text>}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </Modal>
    </Card>
  );
};

const InspectPage: React.FC = () => {
  const { overdueTasks, todayTasks, loading, loadFailed, fetchTasks, completeInspectionTask } = useTasks();
  const { getType } = useInspectionTypes();
  const { data: templates, loading: templatesLoading, error: templatesError } = useTemplates();
  const templateOptions = useMemo(() => {
    if (!templates) return [];
    return templates.inspectionTypes.map(type => ({
      id: type.id,
      name: type.name,
      text: templates.generalTemplates.find(
        template => template.inspectionTypeId === type.id,
      )?.text ?? '',
    }));
  }, [templates]);

  // Today first: that is the work at hand. Visits to wrap up wait below it.
  const sections = [
    { title: 'Today', isPast: false, tasks: todayTasks },
    { title: 'To wrap up', isPast: true, tasks: overdueTasks },
  ].filter(section => section.tasks.length > 0);
  const items = [...todayTasks, ...overdueTasks];

  // "Report" on the Tasks page opens this page at that task.
  const [searchParams] = useSearchParams();
  const linkedTaskId = Number(searchParams.get('task'));
  const isLinkedTaskShown = items.some(task => task.id === linkedTaskId);

  // undefined until the user opens or closes a card; null when they closed the open one.
  const [chosenId, setChosenId] = useState<number | null>();
  const defaultId = isLinkedTaskShown ? linkedTaskId : (findNextVisit(todayTasks) ?? items[0])?.id;
  // After a task is done its card is gone, and the next one opens.
  const openId = chosenId === null || items.some(task => task.id === chosenId) ? chosenId : defaultId;

  const openCard = (id: number | null) => {
    setChosenId(id);
    // Closing the card above moves this one up, sometimes off the screen.
    requestAnimationFrame(() => {
      const card = document.getElementById(`inspect-task-${id}`);
      if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView();
    });
  };

  const completeTask = async (id: number, data: TaskCompletionRequest) => {
    const index = items.findIndex(task => task.id === id);
    const result = await completeInspectionTask(id, data);
    // Go on with the next card in the list, not back to the top.
    if (result !== null) openCard((items[index + 1] ?? items[index - 1])?.id ?? null);
    return result;
  };

  useEffect(() => {
    if (isLinkedTaskShown) document.getElementById(`inspect-task-${linkedTaskId}`)?.scrollIntoView();
  }, [isLinkedTaskShown, linkedTaskId]);

  return (
    <div className="inspect-page">
      <div className="page-toolbar">
        <IndTitle>Inspect</IndTitle>
        <div className="page-toolbar-actions">
          <RefreshButton loading={loading} onClick={fetchTasks} />
        </div>
      </div>

      {loadFailed && <LoadFailed what="inspections" onRetry={fetchTasks} loading={loading} />}

      {items.length === 0 ? (
        loading
          ? <div style={{ textAlign: 'center', padding: 48 }}><Spin /></div>
          : !loadFailed && <Empty description="今天没有需要检查的任务" style={{ marginTop: 48 }} />
      ) : sections.map(section => (
        <section className="tasks-block" key={section.title}>
          <div className="inspect-section-head">
            <h2>{section.title}</h2>
            <span className="tasks-count">{section.tasks.length}</span>
          </div>
          <div className="inspect-list">
            {section.tasks.map(task => {
              const type = getType(task.type);
              return (
                <InspectCard
                  key={task.id}
                  task={task}
                  isPast={section.isPast}
                  isOpen={task.id === openId}
                  onToggle={() => openCard(task.id === openId ? null : task.id)}
                  typeName={type?.name ?? `Type ${task.type ?? '?'}`}
                  typeColor={type?.color}
                  templateOptions={templateOptions}
                  templateLoading={templatesLoading}
                  templateError={templatesError}
                  onComplete={completeTask}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

export default InspectPage;
