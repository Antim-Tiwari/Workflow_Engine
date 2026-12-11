export enum WorkFlowStepsType {
  HTTP = 'HTTP',
  EMAIL = 'EMAIL',
  FUNCTION = 'FUNCTION',
  DELAY = 'DELAY',
  DISCORD = 'DISCORD',
  CONDITION = 'CONDITION',
}

export enum WorkFlowStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export enum WorkflowExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
}

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
}
