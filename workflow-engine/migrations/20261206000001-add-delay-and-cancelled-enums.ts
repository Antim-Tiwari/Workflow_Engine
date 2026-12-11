import { QueryInterface } from 'sequelize';

export = {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_workflow_steps_type" ADD VALUE IF NOT EXISTS 'DELAY';`,
    );
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_workflow_executions_status" ADD VALUE IF NOT EXISTS 'cancelled';`,
    );
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_workflow_executions_status" ADD VALUE IF NOT EXISTS 'skipped';`,
    );
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_step_executions_status" ADD VALUE IF NOT EXISTS 'cancelled';`,
    );
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_step_executions_status" ADD VALUE IF NOT EXISTS 'skipped';`,
    );
  },

  async down(): Promise<void> {
    // PostgreSQL does not support removing enum values directly without recreating the type.
  },
};

