import {
  AutoIncrement,
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from 'sequelize-typescript';
import { Workflow } from './workflow-model';

@Table({
  tableName: 'workflow_schedules',
  timestamps: true,
})
export class WorkflowSchedule extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column({ type: DataType.INTEGER })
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
    unique: true,
    field: 'scheduler_id',
  })
  declare schedulerId: string;

  @Column({
    type: DataType.STRING(100),
    allowNull: false,
  })
  declare cron: string;

  @Column({
    type: DataType.JSONB,
    allowNull: true,
  })
  declare input: Record<string, unknown> | null;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  })
  declare active: boolean;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updatedAt: Date;
}
