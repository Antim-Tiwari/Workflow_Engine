import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize';
import { CreateWorkflowDto } from '../dto/create-workflow-dto';
import { Workflow } from '../models/workflow-model';
import { WorkflowSteps } from '../models/workflow-step-model';
import { ExecuteWorkflowDto } from '../dto/execute-workflow-dto';
import { WorkflowExecutionStatus } from 'src/constant';
import { WorkflowExecution } from '../models/workflow-execution.model';
import { StepExecution } from '../models/step-execution.model';
import { OutboxEvent } from '../models/outbox-event.model';
import { WorkflowSchedule } from '../models/workflow-schedule.model';
import { validateWorkflowDag } from '../dag-validator';

import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class WorkflowService {
  constructor(
    @InjectConnection()
    private readonly sequelize: Sequelize,

    @InjectQueue('workflow-execution')
    private readonly workflowQueue: Queue,
  ) {}

  async createWorkflow(dto: CreateWorkflowDto) {
    validateWorkflowDag(dto.steps);

    const result = await this.sequelize.transaction(async (transaction) => {
      const workflow = await Workflow.create(
        {
          name: dto.name,
          description: dto.description,
          version: 1,
        },
        { transaction },
      );

      const steps = await WorkflowSteps.bulkCreate(
        dto.steps.map((step) => ({
          workflowId: workflow.id,
          name: step.name,
          type: step.type,
          stepOrder: step.stepOrder,
          config: step.config,
        })),
        { transaction },
      );

      return {
        workflow,
        steps,
      };
    });

    return {
      ...result.workflow.toJSON<Record<string, unknown>>(),
      steps: result.steps,
    };
  }

  async updateWorkflow(workflowId: number, dto: CreateWorkflowDto) {
    validateWorkflowDag(dto.steps);

    const workflow = await Workflow.findByPk(workflowId);
    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    const result = await this.sequelize.transaction(async (transaction) => {
      workflow.name = dto.name;
      workflow.description = dto.description ?? workflow.description;
      workflow.version += 1;
      await workflow.save({ transaction });

      // Remove future step definitions for this workflow (in-flight executions
      // already hold references to their StepExecution rows and workflowVersion).
      await WorkflowSteps.destroy({
        where: { workflowId: workflow.id },
        transaction,
      });

      const steps = await WorkflowSteps.bulkCreate(
        dto.steps.map((step) => ({
          workflowId: workflow.id,
          name: step.name,
          type: step.type,
          stepOrder: step.stepOrder,
          config: step.config,
        })),
        { transaction },
      );

      return { workflow, steps };
    });

    return {
      ...result.workflow.toJSON<Record<string, unknown>>(),
      steps: result.steps,
    };
  }

  async executeWorkflow(workflowId: number, dto: ExecuteWorkflowDto) {
    const workflow = await Workflow.findByPk(workflowId);

    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    if (dto.cron) {
      const schedulerId = `workflow-${workflow.id}-cron`;
      await WorkflowSchedule.upsert({
        workflowId: workflow.id,
        schedulerId,
        cron: dto.cron,
        input: dto.input ?? null,
        active: true,
      });

      await this.workflowQueue.upsertJobScheduler(
        schedulerId,
        { pattern: dto.cron },
        {
          name: 'trigger-workflow',
          data: {
            workflowId: workflow.id,
            input: dto.input ?? null,
          },
        },
      );

      return {
        scheduled: true,
        schedulerId,
        workflowId: workflow.id,
        cron: dto.cron,
      };
    }

    if (dto.idempotencyKey) {
      const existing = await WorkflowExecution.findOne({
        where: {
          workflowId: workflow.id,
          idempotencyKey: dto.idempotencyKey,
        },
        include: [{ model: StepExecution, as: 'stepExecutions' }],
      });

      if (existing) {
        return {
          execution: existing,
          stepExecutions: existing.stepExecutions ?? [],
          deduplicated: true,
        };
      }
    }

    return this.createAndEnqueueExecution(
      workflow.id,
      dto.input ?? null,
      dto.delayMs,
      dto.idempotencyKey ?? null,
      workflow.version,
    );
  }

  async createAndEnqueueExecution(
    workflowId: number,
    input: Record<string, unknown> | null = null,
    delayMs?: number,
    idempotencyKey: string | null = null,
    workflowVersion?: number,
  ) {
    let resolvedVersion = workflowVersion;
    if (resolvedVersion === undefined) {
      const workflow = await Workflow.findByPk(workflowId);
      resolvedVersion = workflow?.version ?? 1;
    }

    const result = await this.sequelize.transaction(async (transaction) => {
      const execution = await WorkflowExecution.create(
        {
          workflowId,
          workflowVersion: resolvedVersion,
          idempotencyKey,
          status: WorkflowExecutionStatus.PENDING,
          input,
        },
        { transaction },
      );

      const steps = await WorkflowSteps.findAll({
        where: {
          workflowId,
        },
        order: [['stepOrder', 'ASC']],
        transaction,
      });

      const stepExecutions = await StepExecution.bulkCreate(
        steps.map((step) => ({
          workflowExecutionId: execution.id,
          workflowStepId: step.id,
          status: WorkflowExecutionStatus.PENDING,
          attempt: 0,
          input: null,
          attemptHistory: [],
        })),
        { transaction },
      );

      const outboxEvent = await OutboxEvent.create(
        {
          eventType: 'execute-workflow',
          payload: { workflowExecutionId: execution.id },
          status: 'pending',
          attempts: 0,
        },
        { transaction },
      );

      return { execution, stepExecutions, outboxEvent };
    });

    // Best-effort immediate enqueue; if Redis is temporarily unavailable,
    // OutboxReconcilerService will dispatch the pending outboxEvent.
    try {
      await this.workflowQueue.add(
        'execute-workflow',
        { workflowExecutionId: result.execution.id },
        delayMs ? { delay: delayMs } : undefined,
      );
      result.outboxEvent.status = 'dispatched';
      result.outboxEvent.dispatchedAt = new Date();
      result.outboxEvent.attempts = 1;
      await result.outboxEvent.save();
    } catch (err) {
      console.warn(
        `Immediate queue dispatch failed for execution ${result.execution.id}; outbox reconciler will retry:`,
        err instanceof Error ? err.message : String(err),
      );
    }

    return {
      execution: result.execution,
      stepExecutions: result.stepExecutions,
    };
  }

  async listWorkflows() {
    return Workflow.findAll({
      include: [{ model: WorkflowSteps, as: 'steps' }],
      order: [
        ['id', 'ASC'],
        [{ model: WorkflowSteps, as: 'steps' }, 'stepOrder', 'ASC'],
      ],
    });
  }

  async getWorkflowById(workflowId: number) {
    const workflow = await Workflow.findByPk(workflowId, {
      include: [{ model: WorkflowSteps, as: 'steps' }],
      order: [[{ model: WorkflowSteps, as: 'steps' }, 'stepOrder', 'ASC']],
    });

    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    return workflow;
  }

  async listExecutions(workflowId: number) {
    const workflow = await Workflow.findByPk(workflowId);
    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    return WorkflowExecution.findAll({
      where: { workflowId },
      order: [['createdAt', 'DESC']],
    });
  }

  async getExecutionById(executionId: number) {
    const execution = await WorkflowExecution.findByPk(executionId, {
      include: [
        {
          model: StepExecution,
          as: 'stepExecutions',
          include: [{ model: WorkflowSteps, as: 'workflowStep' }],
        },
      ],
      order: [
        [
          { model: StepExecution, as: 'stepExecutions' },
          { model: WorkflowSteps, as: 'workflowStep' },
          'stepOrder',
          'ASC',
        ],
      ],
    });

    if (!execution) {
      throw new NotFoundException('Workflow execution not found');
    }

    return execution;
  }

  async retryExecution(executionId: number) {
    const execution = await WorkflowExecution.findByPk(executionId);
    if (!execution) {
      throw new NotFoundException('Workflow execution not found');
    }

    if (execution.status !== WorkflowExecutionStatus.FAILED) {
      throw new BadRequestException(
        `Only failed executions can be retried (current status: ${execution.status})`,
      );
    }

    await this.sequelize.transaction(async (transaction) => {
      await StepExecution.update(
        {
          status: WorkflowExecutionStatus.PENDING,
          attempt: 0,
          error: null,
          completedAt: null,
          leaseExpiresAt: null,
          workerId: null,
        },
        {
          where: {
            workflowExecutionId: execution.id,
            status: WorkflowExecutionStatus.FAILED,
          },
          transaction,
        },
      );

      execution.status = WorkflowExecutionStatus.PENDING;
      execution.completedAt = null;
      await execution.save({ transaction });
    });

    await this.workflowQueue.add('execute-workflow', {
      workflowExecutionId: execution.id,
    });

    return execution;
  }

  async cancelExecution(executionId: number) {
    const execution = await WorkflowExecution.findByPk(executionId);
    if (!execution) {
      throw new NotFoundException('Workflow execution not found');
    }

    if (
      execution.status !== WorkflowExecutionStatus.PENDING &&
      execution.status !== WorkflowExecutionStatus.RUNNING
    ) {
      throw new BadRequestException(
        `Cannot cancel execution in ${execution.status} state`,
      );
    }

    await this.sequelize.transaction(async (transaction) => {
      await StepExecution.update(
        {
          status: WorkflowExecutionStatus.CANCELLED,
          completedAt: new Date(),
          leaseExpiresAt: null,
        },
        {
          where: {
            workflowExecutionId: execution.id,
            status: WorkflowExecutionStatus.PENDING,
          },
          transaction,
        },
      );

      execution.status = WorkflowExecutionStatus.CANCELLED;
      execution.completedAt = new Date();
      await execution.save({ transaction });
    });

    return execution;
  }

  async listSchedules(workflowId: number) {
    const workflow = await Workflow.findByPk(workflowId);
    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    return WorkflowSchedule.findAll({
      where: { workflowId },
      order: [['createdAt', 'DESC']],
    });
  }

  async deleteSchedule(workflowId: number, schedulerId: string) {
    const schedule = await WorkflowSchedule.findOne({
      where: { workflowId, schedulerId },
    });

    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }

    await this.workflowQueue.removeJobScheduler(schedulerId);
    schedule.active = false;
    await schedule.save();

    return { deleted: true, schedulerId };
  }
}
