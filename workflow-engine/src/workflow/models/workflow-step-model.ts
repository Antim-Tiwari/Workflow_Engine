import {
  AutoIncrement,
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { WorkFlowStepsType } from 'src/constant';
import { Workflow } from './workflow-model';

@Table({
  tableName: 'workflow_steps',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class WorkflowSteps extends Model {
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
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare name: string;

  @Column({
    type: DataType.ENUM(...Object.values(WorkFlowStepsType)),
    allowNull: false,
  })
  declare type: WorkFlowStepsType;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    field: 'step_order',
  })
  declare stepOrder: number;

  @Column({
    type: DataType.JSONB,
    allowNull: true,
    field: 'config',
  })
  declare config: Record<string, unknown> | null;

  declare createdAt: Date;
  declare updatedAt: Date;
}
