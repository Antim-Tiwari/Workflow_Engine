export type WorkFlowStepsType =
  | 'HTTP'
  | 'EMAIL'
  | 'FUNCTION'
  | 'DELAY'
  | 'DISCORD'
  | 'CONDITION';

export type WorkflowExecutionStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'skipped';

export interface StepPosition {
  x: number;
  y: number;
}

export interface StepConfig {
  dependsOn?: number[];
  nextStepOrder?: number;
  onFailureStepOrder?: number;
  position?: StepPosition;
  // FUNCTION
  handler?: string;
  params?: Record<string, unknown>;
  // HTTP
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  // EMAIL
  to?: string;
  subject?: string;
  text?: string;
  // DELAY
  delayMs?: number;
  // DISCORD
  webhookUrl?: string;
  content?: string;
  username?: string;
  avatarUrl?: string;
  // CONDITION
  left?: unknown;
  operator?: string;
  right?: unknown;
  condition?: {
    field?: string;
    operator?: string;
    value?: unknown;
    trueStepOrder?: number;
    falseStepOrder?: number;
  };
  [key: string]: unknown;
}

export interface WorkflowStep {
  id?: number;
  workflowId?: number;
  name: string;
  type: WorkFlowStepsType;
  stepOrder: number;
  config?: StepConfig;
}

export interface Workflow {
  id: number;
  name: string;
  description?: string | null;
  status?: 'active' | 'inactive';
  version?: number;
  steps: WorkflowStep[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AttemptHistoryEntry {
  attempt: number;
  status: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  error?: string;
}

export interface StepExecution {
  id: number;
  workflowExecutionId: number;
  workflowStepId: number;
  status: WorkflowExecutionStatus;
  attempt: number;
  workerId?: string | null;
  input?: Record<string, unknown> | null;
  output?: Record<string, unknown> | null;
  error?: string | null;
  attemptHistory?: AttemptHistoryEntry[];
  startedAt?: string | null;
  completedAt?: string | null;
  workflowStep?: WorkflowStep;
}

export interface WorkflowExecution {
  id: number;
  workflowId: number;
  workflowVersion?: number;
  status: WorkflowExecutionStatus;
  input?: Record<string, unknown> | null;
  output?: Record<string, unknown> | null;
  idempotencyKey?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string;
  stepExecutions?: StepExecution[];
}

export interface WorkflowSchedule {
  id: number;
  workflowId: number;
  schedulerId: string;
  cron: string;
  input?: Record<string, unknown> | null;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateWorkflowPayload {
  name: string;
  description?: string;
  steps: Array<{
    name: string;
    type: WorkFlowStepsType;
    stepOrder: number;
    config?: StepConfig;
  }>;
}

export interface ExecuteWorkflowPayload {
  input?: Record<string, unknown>;
  delayMs?: number;
  cron?: string;
  idempotencyKey?: string;
}

