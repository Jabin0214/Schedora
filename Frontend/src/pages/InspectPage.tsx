import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Modal, Space, Tag, Typography, Spin, Empty, Input, message, Form, DatePicker, InputNumber } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, CopyOutlined, EnvironmentOutlined, PhoneOutlined, RobotOutlined, SwapOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import api from '../api';
import dayjs from 'dayjs';
import { LoadFailed } from '../components/LoadFailed';
import { useTasks } from '../hooks/useTasks';
import { useInspectionTypes } from '../hooks/useInspectionTypes';
import { useTemplates } from '../hooks/useTemplates';
import { API_ENDPOINTS } from '../config/api';
import { formatInspectionTemplateForCopy } from '../utils/inspectionTextFormat';
import { USERNAME_KEY } from '../auth/session';
import { clearInspectDraft, readInspectDraft, writeInspectDraft } from '../utils/inspectDraft';
import type { InspectDraft } from '../utils/inspectDraft';
import { getInspectionRecord, withInspectionRecord } from '../utils/inspectionRecordNotes';
import { buildDirectionsLink } from '../utils/tenantPhone';
import { TenantContactModal } from './inspect/TenantContactModal';
import { toRecentYear } from '../utils/typedDate';
import type {
  AiInspectionPolishResponse,
  CombinedTask,
  InspectionTaskDto,
  InspectionTaskUpdateRequest,
  TaskCompletionRequest,
} from '../types/api';

const { Text, Title } = Typography;

interface InspectCardProps {
  task: CombinedTask;
  isPast: boolean;
  typeName: string;
  templateOptions: Array<{ id: number; name: string; text: string }>;
  templateLoading: boolean;
  templateError: unknown;
  onComplete: (id: number, data: TaskCompletionRequest) => Promise<unknown>;
}

const InspectCard: React.FC<InspectCardProps> = ({
  task,
  isPast,
  typeName,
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
  const [aiLoading, setAiLoading] = useState(false);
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
    setAiLoading(true);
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
      message.error('AI 润色失败，请检查后端 AI 配置');
    } finally {
      setAiLoading(false);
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

  const copyNotes = () => {
    copy('检查记录', getInspectionRecord(savedNotes));
  };

  const openComplete = () => {
    completeForm.setFieldsValue({
      executionDate: task.scheduledAt ? dayjs(task.scheduledAt) : dayjs(),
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

  const dateLabel = task.scheduledAt ? dayjs(task.scheduledAt).format('MM-DD') : '';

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
      <div className="inspect-card-topline">
        <div className="inspect-card-meta">
          <Tag className="inspect-date-tag" icon={<ClockCircleOutlined />}>
            {dateLabel || 'No date'}
          </Tag>
          <Tag className="inspect-type-tag">{typeName}</Tag>
          <Tag color={task.isBillable ? 'gold' : 'green'} className="inspect-type-tag">
            {task.isBillable ? 'Charged' : 'Free'}
          </Tag>
        </div>
        {isPast && <Text type="secondary" className="inspect-wrap-up-text">To wrap up</Text>}
      </div>
      <Text
        strong
        className="inspect-address"
        onClick={async () => {
          const addr = task.propertyAddress;
          if (!addr) return;
          try {
            await navigator.clipboard.writeText(addr);
            message.success('地址已复制');
          } catch {
            message.error('复制失败');
          }
        }}
      >
        {task.propertyAddress ?? '(no address)'}
      </Text>
      <div className="inspect-quick-actions">
        {task.propertyAddress && (
          <Button icon={<EnvironmentOutlined />} href={buildDirectionsLink(task.propertyAddress)} target="_blank" rel="noreferrer">
            导航
          </Button>
        )}
        {task.propertyId != null && (
          <Button icon={<PhoneOutlined />} onClick={() => setContactOpen(true)}>联系租客</Button>
        )}
      </div>
      {contactOpen && task.propertyId != null && (
        <TenantContactModal
          propertyId={task.propertyId}
          address={task.propertyAddress ?? ''}
          onClose={() => setContactOpen(false)}
        />
      )}
      {savedNotes.trim() && (
        <div className="inspect-saved-notes">
          <Text type="secondary" style={{ fontSize: 12 }}>已保存的备注 / 检查记录</Text>
          <div className="inspect-saved-notes-text">{savedNotes}</div>
        </div>
      )}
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
        <div className="inspect-template-strip" aria-label="Inspection templates">
          {templateOptions.map(template => (
            <Button
              key={template.id}
              className="inspect-template-button"
              size="small"
              icon={<CopyOutlined />}
              onClick={() => copyTemplate(template.name, template.text)}
            >
              {template.name}
            </Button>
          ))}
        </div>
        <Space className="inspect-primary-actions" size={8}>
        {aiResult && (
          <Button className="inspect-action-button" onClick={() => setAiOpen(true)}>
            查看上次 AI 结果
          </Button>
        )}
        <Button
          className="inspect-action-button inspect-copy-notes-button"
          size="middle"
          icon={<CopyOutlined />}
          onClick={copyNotes}
        >
          复制检查记录
        </Button>
        <Button
          className="inspect-action-button"
          size="middle"
          icon={<RobotOutlined />}
          loading={aiLoading}
          onClick={() => handleAiPolish('generalOnly')}
        >
          AI 记录
        </Button>
        <Button
          className="inspect-action-button"
          size="middle"
          icon={<RobotOutlined />}
          loading={aiLoading}
          onClick={() => handleAiPolish('full')}
        >
          AI 润色
        </Button>
        <Button
          className="inspect-action-button"
          size="middle"
          type="primary"
          icon={<CheckCircleOutlined />}
          onClick={openComplete}
        >
          Done
        </Button>
        </Space>
      </div>
      {aiResult?.summary && <Text type="secondary" className="inspect-ai-summary">{aiResult.summary}</Text>}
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
        <Form form={completeForm} layout="vertical">
          <Form.Item name="executionDate" label="Execution Date" normalize={value => toRecentYear(value)} rules={[{ required: true, message: 'Please select a date' }]}>
            <DatePicker
              showTime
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

  const items = useMemo(() => {
    const overdue = overdueTasks.map(t => ({ task: t, isPast: true }));
    const today = todayTasks.map(t => ({ task: t, isPast: false }));
    return [...overdue, ...today].sort((a, b) => {
      const da = a.task.scheduledAt ? dayjs(a.task.scheduledAt).valueOf() : 0;
      const db = b.task.scheduledAt ? dayjs(b.task.scheduledAt).valueOf() : 0;
      return da - db;
    });
  }, [overdueTasks, todayTasks]);

  // "Report" on the Tasks page opens this page at that task.
  const [searchParams] = useSearchParams();
  const linkedTaskId = searchParams.get('task');
  const isLinkedTaskShown = items.some(({ task }) => String(task.id) === linkedTaskId);
  useEffect(() => {
    if (isLinkedTaskShown) document.getElementById(`inspect-task-${linkedTaskId}`)?.scrollIntoView();
  }, [isLinkedTaskShown, linkedTaskId]);

  return (
    <div className="inspect-page">
      <div className="inspect-page-header">
        <div>
          <Title level={4} className="inspect-page-title">Inspect</Title>
          <Text type="secondary" className="inspect-page-subtitle">
            {items.length > 0 ? `${items.length} for today or to wrap up` : 'Field notes workspace'}
          </Text>
        </div>
      </div>

      {loadFailed && <LoadFailed what="inspections" onRetry={fetchTasks} loading={loading} />}

      {loading && items.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin />
        </div>
      ) : items.length === 0 ? (
        !loadFailed && <Empty description="今天没有需要检查的任务" style={{ marginTop: 48 }} />
      ) : (
        <div className="inspect-list">
          {items.map(({ task, isPast }) => {
            const typeName = getType(task.type)?.name ?? `Type ${task.type ?? '?'}`;

            return (
              <InspectCard
                key={task.id}
                task={task}
                isPast={isPast}
                typeName={typeName}
                templateOptions={templateOptions}
                templateLoading={templatesLoading}
                templateError={templatesError}
                onComplete={completeInspectionTask}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default InspectPage;
