import { QueryInterface, DataTypes } from 'sequelize';
import { WorkFlowStepsType } from 'src/constant';

export = {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('workflow_steps', {
      id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },

      workflow_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'workflows',
          key: 'id',
        },
      },

      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },

      type: {
        type: DataTypes.ENUM(
          WorkFlowStepsType.FUNCTION,
          WorkFlowStepsType.EMAIL,
          WorkFlowStepsType.HTTP,
        ),
        allowNull: false,
      },

      step_order: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      config: {
        type: DataTypes.JSONB,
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
    await queryInterface.dropTable('workflow_steps');
    await queryInterface.sequelize.query(
      `DROP TYPE IF EXISTS "enum_workflow_steps_type" CASCADE;`,
    );
  },
};
