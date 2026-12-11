import {
  Table,
  Column,
  CreatedAt,
  Model,
  DataType,
  PrimaryKey,
  AutoIncrement,
  ForeignKey,
  BelongsTo,
  HasMany,
  UpdatedAt,
} from 'sequelize-typescript';

import { WorkflowExecutionStatus } from 'src/constant';
import { Workflow } from './workflow-model';
import { WorkflowSteps } from './workflow-step-model';
import { StepExecution } from './step-execution.model';

@Table({
  tableName: 'workflow_executions',
  timestamps: true,
})
export class WorkflowExecution extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column({
    type: DataType.INTEGER,
  })
  declare id: number;

  @ForeignKey(() => Workflow)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    field: 'workflow_id',
  })
  declare workflowId: number;

  @BelongsTo(() => Workflow)
  declare workflow: Workflow;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 1,
    field: 'workflow_version',
  })
  declare workflowVersion: number;

  @Column({
    type: DataType.STRING(255),
    allowNull: true,
    field: 'idempotency_key',
  })
  declare idempotencyKey: string | null;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  declare version: number;

  @Column({
    type: DataType.ENUM(...Object.values(WorkflowExecutionStatus)),
    allowNull: false,
    defaultValue: WorkflowExecutionStatus.PENDING,
  })
  declare status: WorkflowExecutionStatus;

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

  @ForeignKey(() => WorkflowSteps)
  @Column({
    type: DataType.INTEGER,
    allowNull: true,
    field: 'current_step_id',
  })
  declare currentStepId: number | null;

  @BelongsTo(() => WorkflowSteps)
  declare currentStep: WorkflowSteps | null;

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

  @HasMany(() => StepExecution)
  declare stepExecutions: StepExecution[];

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updatedAt: Date;
}
