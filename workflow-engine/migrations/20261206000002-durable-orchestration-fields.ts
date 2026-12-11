import { QueryInterface, DataTypes, Op } from 'sequelize';

export = {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.addColumn('workflow_executions', 'workflow_version', {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    });

    await queryInterface.addColumn('workflow_executions', 'idempotency_key', {
      type: DataTypes.STRING(255),
      allowNull: true,
    });

    await queryInterface.addColumn('workflow_executions', 'version', {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });

    await queryInterface.addIndex(
      'workflow_executions',
      ['workflow_id', 'idempotency_key'],
      {
        unique: true,
        name: 'uq_workflow_executions_workflow_id_idempotency_key',
        where: { idempotency_key: { [Op.ne]: null } },
      },
    );

    await queryInterface.addColumn('step_executions', 'version', {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });

    await queryInterface.addColumn('step_executions', 'worker_id', {
      type: DataTypes.STRING(255),
      allowNull: true,
    });

    await queryInterface.addColumn('step_executions', 'lease_expires_at', {
      type: DataTypes.DATE,
      allowNull: true,
    });

    await queryInterface.addColumn('step_executions', 'attempt_history', {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    });

    await queryInterface.createTable('workflow_schedules', {
      id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      workflow_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'workflows', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      scheduler_id: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
      },
      cron: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      input: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    });

    await queryInterface.createTable('outbox_events', {
      id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      event_type: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      payload: {
        type: DataTypes.JSONB,
        allowNull: false,
      },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'pending',
      },
      attempts: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      dispatched_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.dropTable('outbox_events');
    await queryInterface.dropTable('workflow_schedules');
    await queryInterface.removeColumn('step_executions', 'attempt_history');
    await queryInterface.removeColumn('step_executions', 'lease_expires_at');
    await queryInterface.removeColumn('step_executions', 'worker_id');
    await queryInterface.removeColumn('step_executions', 'version');
    await queryInterface.removeIndex(
      'workflow_executions',
      'uq_workflow_executions_workflow_id_idempotency_key',
    );
    await queryInterface.removeColumn('workflow_executions', 'version');
    await queryInterface.removeColumn('workflow_executions', 'idempotency_key');
    await queryInterface.removeColumn(
      'workflow_executions',
      'workflow_version',
    );
  },
};
