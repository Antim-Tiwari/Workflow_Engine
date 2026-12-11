import { QueryInterface } from 'sequelize';

export = {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_workflow_steps_type" ADD VALUE IF NOT EXISTS 'CONDITION';`,
    );
  },

  async down(): Promise<void> {
    // PostgreSQL does not support removing enum values directly without recreating the type.
  },
};

