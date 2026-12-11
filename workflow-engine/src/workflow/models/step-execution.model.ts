import {
  Table,
  Column,
  Model,
  DataType,
  PrimaryKey,
  AutoIncrement,
  ForeignKey,
  BelongsTo,
} from 'sequelize-typescript';

import { WorkflowExecution } from './workflow-execution.model';
import { WorkflowSteps } from './workflow-step-model';
import { WorkflowExecutionStatus } from 'src/constant';

@Table({
  tableName: 'step_executions',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class StepExecution extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column({
    type: DataType.INTEGER,
  })
  declare id: number;

  @ForeignKey(() => WorkflowExecution)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    field: 'workflow_execution_id',
  })
  declare workflowExecutionId: number;

  @BelongsTo(() => WorkflowExecution)
  declare workflowExecution: WorkflowExecution;

  @ForeignKey(() => WorkflowSteps)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    field: 'workflow_step_id',
  })
  declare workflowStepId: number;

  @BelongsTo(() => WorkflowSteps)
  declare workflowStep: WorkflowSteps;

  @Column({
    type: DataType.ENUM(...Object.values(WorkflowExecutionStatus)),
    allowNull: false,
    defaultValue: WorkflowExecutionStatus.PENDING,
  })
  declare status: WorkflowExecutionStatus;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 1,
  })
  declare attempt: number;

  @Column({
    type: DataType.JSONB,
    allowNull: true,
  })
  declare input: Record<string, unknown> | null;

  @Column({
    type: DataType.JSONB,
    allowNull: true,
  })
  declare output: Record<string, unknown> | null;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
  })
  declare error: string | null;

  @Column({
    type: DataType.DATE,
    allowNull: true,
    field: 'started_at',
  })
  declare startedAt: Date | null;

  @Column({
    type: DataType.DATE,
    allowNull: true,
    field: 'completed_at',
  })
  declare completedAt: Date | null;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  declare version: number;

  @Column({
    type: DataType.STRING(255),
    allowNull: true,
    field: 'worker_id',
  })
  declare workerId: string | null;

  @Column({
    type: DataType.DATE,
    allowNull: true,
    field: 'lease_expires_at',
  })
  declare leaseExpiresAt: Date | null;

  @Column({
    type: DataType.JSONB,
    allowNull: false,
    defaultValue: [],
    field: 'attempt_history',
  })
  declare attemptHistory: Array<Record<string, unknown>>;

  declare createdAt: Date;
  declare updatedAt: Date;
}
