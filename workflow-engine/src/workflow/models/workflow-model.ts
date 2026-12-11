import {
  Column,
  DataType,
  Model,
  PrimaryKey,
  Table,
  AutoIncrement,
  HasMany,
} from 'sequelize-typescript';
import { WorkflowSteps } from './workflow-step-model';

@Table({
  tableName: 'workflows',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class Workflow extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column({
    type: DataType.INTEGER,
  })
  declare id: number;

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare name: string;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
  })
  declare description: string | null;

  @Column({
    type: DataType.ENUM('active', 'inactive'),
    allowNull: false,
    defaultValue: 'active',
  })
  declare status: 'active' | 'inactive';

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 1,
  })
  declare version: number;

  @HasMany(() => WorkflowSteps)
  declare steps: WorkflowSteps[];

  declare createdAt: Date;
  declare updatedAt: Date;
}
