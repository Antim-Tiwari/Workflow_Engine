import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Op } from 'sequelize';
import { WorkflowExecutionStatus } from 'src/constant';
import { OutboxEvent } from '../models/outbox-event.model';
import { StepExecution } from '../models/step-execution.model';

@Injectable()
export class OutboxReconcilerService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectQueue('workflow-execution')
    private readonly workflowQueue: Queue,
  ) {}

  onModuleInit(): void {
    // Run periodic reconciliation; unref so it never blocks shutdown or tests.
    this.timer = setInterval(() => {
      void this.reconcileAll();
    }, 15000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async reconcileAll(): Promise<void> {
    try {
      await this.reconcilePendingOutbox();
      await this.reconcileStalledSteps();
    } catch (err) {
      console.error('Reconciliation sweep error:', err);
    }
  }

  async reconcilePendingOutbox(minAgeMs = 5000): Promise<number> {
    const cutoff = new Date(Date.now() - minAgeMs);
    const pendingEvents = await OutboxEvent.findAll({
      where: {
        status: 'pending',
        createdAt: { [Op.lt]: cutoff },
      },
      limit: 50,
    });

    let dispatchedCount = 0;
    for (const event of pendingEvents) {
      try {
        await this.workflowQueue.add(event.eventType, event.payload);
        event.status = 'dispatched';
        event.dispatchedAt = new Date();
        event.attempts += 1;
        await event.save();
        dispatchedCount += 1;
      } catch (err) {
        event.attempts += 1;
        await event.save();
        console.error(
          `Failed to dispatch outbox event ${event.id}:`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    return dispatchedCount;
  }

  async reconcileStalledSteps(): Promise<number> {
    const now = new Date();
    const stalledSteps = await StepExecution.findAll({
      where: {
        status: WorkflowExecutionStatus.RUNNING,
        leaseExpiresAt: { [Op.lt]: now },
      },
      limit: 50,
    });

    let recoveredCount = 0;
    for (const stepExec of stalledSteps) {
      await this.workflowQueue.add('execute-step', {
        workflowExecutionId: stepExec.workflowExecutionId,
        stepExecutionId: stepExec.id,
      });
      recoveredCount += 1;
    }

    return recoveredCount;
  }
}
