import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dayjs from 'dayjs';
import { message } from 'antd';
import api from '../api';
import { API_ENDPOINTS } from '../config/api';
import { handleApiError } from '../utils/errorHandler';
import { useApi } from './useApi';
import { bucketTasks } from './taskBuckets';
import { mergeTaskEdit } from './mergeTaskEdit';
import type {
  InspectionTaskDto,
  CombinedTask,
  BillingPolicy,
  InspectionTaskCreateRequest,
  InspectionTaskUpdateRequest,
  TaskCompletionRequest,
} from '../types/api';

const REFRESH_AFTER_MS = 60_000;

const currentDay = () => dayjs().format('YYYY-MM-DD');

export function useTasks() {
  const [combinedTasks, setCombinedTasks] = useState<CombinedTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [day, setDay] = useState(currentDay);
  const lastFetchRef = useRef(0);

  const { execute: executeApi } = useApi();

  const toTask = (task: InspectionTaskDto): CombinedTask => ({
    id: task.id,
    taskType: 'inspection',
    propertyId: task.propertyId,
    propertyAddress: task.propertyAddress,
    propertyBillingPolicy: task.billingPolicy as BillingPolicy,
    scheduledAt: task.scheduledAt,
    waitUntil: task.waitUntil,
    type: task.type,
    isBillable: task.isBillable,
    notes: task.notes,
  });

  const fetchTasks = useCallback(async () => {
    lastFetchRef.current = Date.now();
    setLoading(true);
    try {
      const res = await api.get<InspectionTaskDto[]>(API_ENDPOINTS.inspectionTasks);
      setCombinedTasks(res.data.map(toTask));
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      handleApiError(error, 'Failed to fetch tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  const createInspectionTask = useCallback(async (data: InspectionTaskCreateRequest) => {
    const result = await executeApi(
      () => api.post<InspectionTaskDto>(API_ENDPOINTS.inspectionTasks, data),
      'Task created'
    );
    if (result) await fetchTasks();
    return result;
  }, [executeApi, fetchTasks]);

  /** `opened` is the task as it was when the user started editing it. */
  const updateInspectionTask = useCallback(async (opened: CombinedTask, edited: InspectionTaskUpdateRequest) => {
    let latest: InspectionTaskDto | undefined;
    try {
      const res = await api.get<InspectionTaskDto[]>(API_ENDPOINTS.inspectionTasks, { params: { includeInactive: true } });
      latest = res.data.find(t => t.id === opened.id);
    } catch (error) {
      handleApiError(error, 'Failed to save the task');
      return false;
    }
    if (!latest) {
      message.error('This task was already finished or deleted, so nothing was saved');
      await fetchTasks();
      return false;
    }
    const merged = mergeTaskEdit(opened, edited, latest);
    if (!merged) {
      message.error('The notes were changed on another device. Copy your text, then close this task and open it again', 8);
      await fetchTasks();
      return false;
    }
    const success = await executeApi(
      () => api.put(`${API_ENDPOINTS.inspectionTasks}/${opened.id}`, merged),
      'Task updated'
    );
    if (success !== null) await fetchTasks();
    return success !== null;
  }, [executeApi, fetchTasks]);

  const deleteInspectionTask = useCallback(async (id: number) => {
    const success = await executeApi(
      () => api.delete(`${API_ENDPOINTS.inspectionTasks}/${id}`),
      'Task deleted'
    );
    if (success !== null) {
      setCombinedTasks(prev => prev.filter(t => t.id !== id));
    } else {
      // It may have been finished or deleted on another device.
      await fetchTasks();
    }
    return success !== null;
  }, [executeApi, fetchTasks]);

  const completeInspectionTask = useCallback(async (id: number, data: TaskCompletionRequest) => {
    const result = await executeApi(
      () => api.post(`${API_ENDPOINTS.inspectionTasks}/${id}/complete`, data),
      'Task completed'
    );
    // Refresh after a failure too: on a weak signal the task may be done although the reply was lost.
    await fetchTasks();
    return result;
  }, [executeApi, fetchTasks]);

  const { overdueTasks, todayTasks, tomorrowTasks, upcomingTasks, unscheduledTasks, waitingTasks } = useMemo(
    () => bucketTasks(combinedTasks, dayjs(day)),
    [combinedTasks, day]
  );

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Phones keep the page open for days. Coming back to it must not show an earlier day as "today".
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      setDay(currentDay());
      if (Date.now() - lastFetchRef.current > REFRESH_AFTER_MS) fetchTasks();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [fetchTasks]);

  return {
    tasks: combinedTasks,
    loading,
    loadFailed,
    overdueTasks,
    todayTasks,
    tomorrowTasks,
    upcomingTasks,
    unscheduledTasks,
    waitingTasks,
    fetchTasks,
    createInspectionTask,
    updateInspectionTask,
    deleteInspectionTask,
    completeInspectionTask,
  };
}
