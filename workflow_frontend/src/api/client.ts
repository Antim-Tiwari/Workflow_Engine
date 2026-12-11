import type {
  CreateWorkflowPayload,
  ExecuteWorkflowPayload,
  Workflow,
  WorkflowExecution,
  WorkflowSchedule,
} from '../types/workflow';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (Array.isArray(data?.message)) {
        message = data.message.join(', ');
      } else if (data?.message) {
        message = String(data.message);
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export const workflowApi = {
  listWorkflows: () => request<Workflow[]>('/workflows'),

  getWorkflow: (workflowId: number) =>
    request<Workflow>(`/workflows/${workflowId}`),

  createWorkflow: (payload: CreateWorkflowPayload) =>
    request<Workflow>('/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWorkflow: (workflowId: number, payload: CreateWorkflowPayload) =>
    request<Workflow>(`/workflows/${workflowId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  executeWorkflow: (workflowId: number, payload: ExecuteWorkflowPayload) =>
    request<
      | { execution: WorkflowExecution; stepExecutions: unknown[] }
      | { scheduled: true; schedulerId: string; workflowId: number; cron: string }
    >(`/workflows/${workflowId}/execute`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listExecutions: (workflowId: number) =>
    request<WorkflowExecution[]>(`/workflows/${workflowId}/executions`),

  getExecution: (executionId: number) =>
    request<WorkflowExecution>(`/workflows/executions/${executionId}`),

  retryExecution: (executionId: number) =>
    request<WorkflowExecution>(`/workflows/executions/${executionId}/retry`, {
      method: 'POST',
    }),

  cancelExecution: (executionId: number) =>
    request<WorkflowExecution>(`/workflows/executions/${executionId}/cancel`, {
      method: 'POST',
    }),

  listSchedules: (workflowId: number) =>
    request<WorkflowSchedule[]>(`/workflows/${workflowId}/schedules`),

  deleteSchedule: (workflowId: number, schedulerId: string) =>
    request<{ deleted: true; schedulerId: string }>(
      `/workflows/${workflowId}/schedules/${encodeURIComponent(schedulerId)}`,
      { method: 'DELETE' },
    ),
};

