import { QueryInterface, DataTypes } from 'sequelize';
import { WorkflowExecutionStatus } from 'src/constant';

export = {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('step_executions', {
      id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },

      workflowExecutionId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'workflow_execution_id',
        references: {
          model: 'workflow_executions',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },

      workflowStepId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'workflow_step_id',
        references: {
          model: 'workflow_steps',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },

      status: {
        type: DataTypes.ENUM(...Object.values(WorkflowExecutionStatus)),
        allowNull: false,
        defaultValue: WorkflowExecutionStatus.PENDING,
      },

      attempt: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },

      input: {
        type: DataTypes.JSONB,
        allowNull: true,
      },

      output: {
        type: DataTypes.JSONB,
        allowNull: true,
      },

      error: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      startedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'started_at',
      },

      completedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'completed_at',
      },

      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'created_at',
        defaultValue: DataTypes.NOW,
      },

      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'updated_at',
        defaultValue: DataTypes.NOW,
      },
    });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.dropTable('step_executions');
  },
};
