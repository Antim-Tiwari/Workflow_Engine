import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Optional } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { Op } from 'sequelize';
import { WorkflowExecution } from './models/workflow-execution.model';
import { WorkFlowStepsType, WorkflowExecutionStatus } from 'src/constant';
import { StepExecution } from './models/step-execution.model';
import { WorkflowSteps } from './models/workflow-step-model';
import { StepExecutorService } from './services/step-executor.service';
import { HttpStepError } from './errors/http-step.error';
import { NetworkStepError } from './errors/network-step.error';
import { WorkflowService } from './services/workflow.service';

interface WorkflowJobData {
  workflowExecutionId?: number;
  stepExecutionId?: number;
  workflowId?: number;
  input?: Record<string, unknown> | null;
}

interface BranchConditionConfig {
  field?: string;
  operator?: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'truthy';
  value?: unknown;
  trueStepOrder?: number;
  falseStepOrder?: number;
}

@Processor('workflow-execution')
export class WorkflowProcessor extends WorkerHost {
  private readonly defaultLeaseMs = 30000;

  constructor(
    private readonly stepExecutor: StepExecutorService,
    @InjectQueue('workflow-execution')
    private readonly workflowQueue: Queue,
    @Optional()
    private readonly workflowService?: WorkflowService,
  ) {
    super();
  }

  async process(job: Job<WorkflowJobData>) {
    console.log(`Worker received job: ${job.name} (Job ID: ${job.id})`);

    if (job.name === 'trigger-workflow') {
      if (!job.data.workflowId || !this.workflowService) {
        throw new Error(
          'trigger-workflow job requires workflowId and WorkflowService',
        );
      }
      await this.workflowService.createAndEnqueueExecution(
        job.data.workflowId,
        job.data.input ?? null,
      );
      return;
    }

    if (job.name === 'execute-step') {
      if (!job.data.workflowExecutionId || !job.data.stepExecutionId) {
        throw new Error(
          'execute-step job requires workflowExecutionId and stepExecutionId',
        );
      }
      await this.processStepJob(
        job.data.workflowExecutionId,
        job.data.stepExecutionId,
      );
      return;
    }

    if (!job.data.workflowExecutionId) {
      throw new Error('execute-workflow job requires workflowExecutionId');
    }

    await this.processWorkflowCoordinator(job.data.workflowExecutionId);
  }

  private async processWorkflowCoordinator(
    workflowExecutionId: number,
  ): Promise<void> {
    const execution = await WorkflowExecution.findByPk(workflowExecutionId);
    if (!execution) {
      throw new Error(`Workflow execution ${workflowExecutionId} not found`);
    }

    if (
      execution.status === WorkflowExecutionStatus.COMPLETED ||
      execution.status === WorkflowExecutionStatus.FAILED ||
      execution.status === WorkflowExecutionStatus.CANCELLED
    ) {
      return;
    }

    if (execution.status === WorkflowExecutionStatus.PENDING) {
      const [claimed] = await WorkflowExecution.update(
        {
          status: WorkflowExecutionStatus.RUNNING,
          startedAt: new Date(),
          version: (execution.version ?? 0) + 1,
        },
        {
          where: {
            id: execution.id,
            status: WorkflowExecutionStatus.PENDING,
            version: execution.version ?? 0,
          },
        },
      );

      if (claimed > 0) {
        execution.status = WorkflowExecutionStatus.RUNNING;
      }
    }

    await this.dispatchReadySteps(execution);
  }

  private async dispatchReadySteps(
    execution: WorkflowExecution,
  ): Promise<void> {
    await execution.reload();
    const currentStatus = execution.status;
    if (
      currentStatus === WorkflowExecutionStatus.COMPLETED ||
      currentStatus === WorkflowExecutionStatus.FAILED ||
      currentStatus === WorkflowExecutionStatus.CANCELLED
    ) {
      return;
    }

    const allStepExecutions = await StepExecution.findAll({
      where: { workflowExecutionId: execution.id },
      include: [{ model: WorkflowSteps, as: 'workflowStep' }],
      order: [
        [{ model: WorkflowSteps, as: 'workflowStep' }, 'stepOrder', 'ASC'],
      ],
    });

    // Map each onFailureStepOrder target to the source step(s) that route to it on failure
    const failureTargets = new Map<number, StepExecution[]>();
    for (const se of allStepExecutions) {
      const targetOrder = se.workflowStep.config?.onFailureStepOrder;
      if (typeof targetOrder === 'number') {
        const list = failureTargets.get(targetOrder) ?? [];
        list.push(se);
        failureTargets.set(targetOrder, list);
      }
    }

    // Propagate SKIPPED status to any DAG steps whose dependencies failed or were skipped,
    // and to failure-handler steps whose source steps all completed/skipped without failing
    let propagatedSkip = true;
    while (propagatedSkip) {
      propagatedSkip = false;
      for (const se of allStepExecutions) {
        if (se.status !== WorkflowExecutionStatus.PENDING) continue;

        const failureSources = failureTargets.get(se.workflowStep.stepOrder);
        if (
          failureSources &&
          failureSources.every(
            (src) =>
              src.status === WorkflowExecutionStatus.COMPLETED ||
              src.status === WorkflowExecutionStatus.SKIPPED,
          )
        ) {
          se.status = WorkflowExecutionStatus.SKIPPED;
          se.completedAt = new Date();
          await se.save();
          propagatedSkip = true;
          continue;
        }

        const deps = se.workflowStep.config?.dependsOn;
        if (!Array.isArray(deps)) continue;

        const hasFailedOrSkipped = (deps as number[]).some((depOrder) => {
          const depStep = allStepExecutions.find(
            (s) => s.workflowStep.stepOrder === depOrder,
          );
          return (
            !depStep ||
            depStep.status === WorkflowExecutionStatus.FAILED ||
            depStep.status === WorkflowExecutionStatus.SKIPPED
          );
        });

        if (hasFailedOrSkipped) {
          se.status = WorkflowExecutionStatus.SKIPPED;
          se.completedAt = new Date();
          await se.save();
          propagatedSkip = true;
        }
      }
    }

    const pendingSteps = allStepExecutions.filter(
      (se) => se.status === WorkflowExecutionStatus.PENDING,
    );
    const runningSteps = allStepExecutions.filter(
      (se) => se.status === WorkflowExecutionStatus.RUNNING,
    );

    if (pendingSteps.length === 0 && runningSteps.length === 0) {
      await this.finalizeExecution(execution, allStepExecutions);
      return;
    }

    // Collect DAG steps whose dependsOn prerequisites are all COMPLETED
    const runnableSteps: StepExecution[] = [];
    for (const se of pendingSteps) {
      const deps = se.workflowStep.config?.dependsOn;
      if (Array.isArray(deps)) {
        const allDepsCompleted = (deps as number[]).every((depOrder) => {
          const depStep = allStepExecutions.find(
            (s) => s.workflowStep.stepOrder === depOrder,
          );
          return depStep?.status === WorkflowExecutionStatus.COMPLETED;
        });
        if (allDepsCompleted) {
          runnableSteps.push(se);
        }
      }
    }

    // Fall back to next sequential step (without dependsOn) when no DAG steps are ready and nothing is running
    if (runnableSteps.length === 0 && runningSteps.length === 0) {
      const nextSequential = pendingSteps.find((se) => {
        if (Array.isArray(se.workflowStep.config?.dependsOn)) {
          return false;
        }
        const failureSources = failureTargets.get(se.workflowStep.stepOrder);
        if (
          failureSources &&
          !failureSources.some(
            (src) => src.status === WorkflowExecutionStatus.FAILED,
          )
        ) {
          return false;
        }
        return true;
      });
      if (nextSequential) {
        runnableSteps.push(nextSequential);
      } else {
        // Remaining steps have unmet dependencies that cannot progress
        await this.finalizeExecution(execution, allStepExecutions);
        return;
      }
    }

    if (runnableSteps.length > 0) {
      execution.currentStepId = runnableSteps[0].workflowStepId;
      await execution.save();

      await Promise.all(
        runnableSteps.map((se) =>
          this.workflowQueue.add('execute-step', {
            workflowExecutionId: execution.id,
            stepExecutionId: se.id,
          }),
        ),
      );
    }
  }

  private async processStepJob(
    workflowExecutionId: number,
    stepExecutionId: number,
  ): Promise<void> {
    const execution = await WorkflowExecution.findByPk(workflowExecutionId);
    if (!execution) {
      throw new Error(`Workflow execution ${workflowExecutionId} not found`);
    }

    if (
      execution.status === WorkflowExecutionStatus.COMPLETED ||
      execution.status === WorkflowExecutionStatus.FAILED ||
      execution.status === WorkflowExecutionStatus.CANCELLED
    ) {
      return;
    }

    const stepExecution = await StepExecution.findByPk(stepExecutionId, {
      include: [{ model: WorkflowSteps, as: 'workflowStep' }],
    });

    if (!stepExecution) {
      throw new Error(`Step execution ${stepExecutionId} not found`);
    }

    if (
      stepExecution.status === WorkflowExecutionStatus.COMPLETED ||
      stepExecution.status === WorkflowExecutionStatus.FAILED ||
      stepExecution.status === WorkflowExecutionStatus.SKIPPED ||
      stepExecution.status === WorkflowExecutionStatus.CANCELLED
    ) {
      return;
    }

    const stepConfig = stepExecution.workflowStep.config || {};
    const maxAttempts = Number(stepConfig.maxAttempts ?? 3);
    const backoffMs = Number(stepConfig.backoffMs ?? 2000);

    // Crash recovery / active-lease check for steps found in RUNNING state
    if (stepExecution.status === WorkflowExecutionStatus.RUNNING) {
      if (
        stepExecution.leaseExpiresAt &&
        stepExecution.leaseExpiresAt.getTime() > Date.now()
      ) {
        console.warn(
          `Step ${stepExecution.id} is actively leased by ${stepExecution.workerId} until ${stepExecution.leaseExpiresAt.toISOString()}. Skipping duplicate delivery.`,
        );
        return;
      }

      if (stepExecution.attempt >= maxAttempts) {
        const msg =
          `Step ${stepExecution.id} was left in RUNNING state after exhausting all ` +
          `${maxAttempts} configured attempts. Marking as FAILED.`;
        await this.failStepAndExecution(execution, stepExecution, msg);
        throw new Error(msg);
      }

      if (!stepConfig.idempotent) {
        const msg =
          `Step ${stepExecution.id} was interrupted while RUNNING. ` +
          `Because it is not marked as idempotent, repeating it may cause duplicate external side-effects. ` +
          `Halting workflow execution for reconciliation.`;
        await this.failStepAndExecution(execution, stepExecution, msg);
        throw new Error(msg);
      }
    }

    // Build deterministic data-flow context
    const allStepExecutions = await StepExecution.findAll({
      where: { workflowExecutionId: execution.id },
      include: [{ model: WorkflowSteps, as: 'workflowStep' }],
      order: [
        [{ model: WorkflowSteps, as: 'workflowStep' }, 'stepOrder', 'ASC'],
      ],
    });

    const inputData = this.buildDeterministicInput(
      execution,
      stepExecution,
      allStepExecutions,
    );

    // Atomic optimistic lock claim
    const currentVersion = stepExecution.version ?? 0;
    const nextAttempt = stepExecution.attempt + 1;
    const workerId = `worker-${process.pid}`;
    const attemptStartedAt = new Date();
    const leaseExpiresAt = new Date(Date.now() + this.defaultLeaseMs);

    const [claimed] = await StepExecution.update(
      {
        status: WorkflowExecutionStatus.RUNNING,
        attempt: nextAttempt,
        version: currentVersion + 1,
        workerId,
        leaseExpiresAt,
        input: inputData,
        startedAt: stepExecution.startedAt ?? attemptStartedAt,
      },
      {
        where: {
          id: stepExecution.id,
          version: currentVersion,
          status: {
            [Op.in]: [
              WorkflowExecutionStatus.PENDING,
              WorkflowExecutionStatus.RUNNING,
            ],
          },
        },
      },
    );

    if (claimed === 0) {
      console.warn(
        `Step ${stepExecution.id} could not be claimed (optimistic lock contention). Skipping.`,
      );
      return;
    }

    stepExecution.status = WorkflowExecutionStatus.RUNNING;
    stepExecution.attempt = nextAttempt;
    stepExecution.version = currentVersion + 1;
    stepExecution.workerId = workerId;
    stepExecution.leaseExpiresAt = leaseExpiresAt;
    stepExecution.input = inputData;

    try {
      const output = await this.stepExecutor.execute(
        stepExecution.workflowStep,
        {
          executionId: execution.id,
          stepExecutionId: stepExecution.id,
          inputData,
        },
      );

      const completedAt = new Date();
      const history = Array.isArray(stepExecution.attemptHistory)
        ? [...stepExecution.attemptHistory]
        : [];
      history.push({
        attempt: nextAttempt,
        status: 'completed',
        startedAt: attemptStartedAt.toISOString(),
        completedAt: completedAt.toISOString(),
      });

      stepExecution.output = output;
      stepExecution.status = WorkflowExecutionStatus.COMPLETED;
      stepExecution.error = null;
      stepExecution.completedAt = completedAt;
      stepExecution.leaseExpiresAt = null;
      stepExecution.workerId = null;
      stepExecution.version = (stepExecution.version ?? 0) + 1;
      stepExecution.attemptHistory = history;
      await stepExecution.save();

      const targetStepOrder = this.resolveNextStepOrder(
        stepConfig,
        output,
        stepExecution.workflowStep.type,
      );
      if (targetStepOrder !== null) {
        await this.skipUntakenConditionBranch(
          allStepExecutions,
          stepConfig,
          targetStepOrder,
        );
        await this.skipIntermediateSteps(
          allStepExecutions,
          stepExecution.workflowStep.stepOrder,
          targetStepOrder,
        );
      } else if (stepConfig.endWorkflow === true) {
        await this.skipRemainingSteps(
          allStepExecutions,
          stepExecution.workflowStep.stepOrder,
        );
      }

      if (
        stepExecution.workflowStep.type === WorkFlowStepsType.DELAY &&
        typeof output.delayMs === 'number' &&
        output.delayMs > 0
      ) {
        await this.workflowQueue.add(
          'execute-workflow',
          { workflowExecutionId: execution.id },
          { delay: output.delayMs },
        );
        return;
      }

      await this.dispatchReadySteps(execution);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const failedAt = new Date();
      const history = Array.isArray(stepExecution.attemptHistory)
        ? [...stepExecution.attemptHistory]
        : [];
      history.push({
        attempt: nextAttempt,
        status: 'failed',
        error: errorMessage,
        startedAt: attemptStartedAt.toISOString(),
        completedAt: failedAt.toISOString(),
      });

      stepExecution.error = errorMessage;
      stepExecution.attemptHistory = history;
      stepExecution.leaseExpiresAt = null;
      stepExecution.workerId = null;
      stepExecution.version = (stepExecution.version ?? 0) + 1;

      const isRetryable =
        (error instanceof HttpStepError && error.isRetryable) ||
        (error instanceof NetworkStepError && error.isRetryable);

      if (isRetryable && nextAttempt < maxAttempts) {
        stepExecution.status = WorkflowExecutionStatus.PENDING;
        await stepExecution.save();

        await this.workflowQueue.add(
          'execute-step',
          {
            workflowExecutionId: execution.id,
            stepExecutionId: stepExecution.id,
          },
          { delay: backoffMs },
        );
        return;
      }

      stepExecution.status = WorkflowExecutionStatus.FAILED;
      stepExecution.completedAt = failedAt;
      await stepExecution.save();

      if (typeof stepConfig.onFailureStepOrder === 'number') {
        await this.skipIntermediateSteps(
          allStepExecutions,
          stepExecution.workflowStep.stepOrder,
          stepConfig.onFailureStepOrder,
        );
        await this.dispatchReadySteps(execution);
        return;
      }

      execution.status = WorkflowExecutionStatus.FAILED;
      execution.completedAt = failedAt;
      await execution.save();

      throw error;
    }
  }

  private buildDeterministicInput(
    execution: WorkflowExecution,
    currentStep: StepExecution,
    allStepExecutions: StepExecution[],
  ): Record<string, unknown> {
    const completedOutputsByOrder: Record<string, unknown> = {};
    for (const se of allStepExecutions) {
      if (se.status === WorkflowExecutionStatus.COMPLETED) {
        completedOutputsByOrder[String(se.workflowStep.stepOrder)] = se.output;
      }
    }

    let previousOutput: unknown = null;
    const deps = currentStep.workflowStep.config?.dependsOn;
    if (Array.isArray(deps)) {
      if (deps.length === 1) {
        previousOutput = completedOutputsByOrder[String(deps[0])] ?? null;
      }
    } else {
      const priorCompleted = [...allStepExecutions]
        .filter(
          (se) =>
            se.status === WorkflowExecutionStatus.COMPLETED &&
            se.workflowStep.stepOrder < currentStep.workflowStep.stepOrder,
        )
        .pop();
      previousOutput = priorCompleted?.output ?? null;
    }

    return {
      workflowInput: execution.input ?? {},
      previousOutput,
      steps: completedOutputsByOrder,
    };
  }

  private async failStepAndExecution(
    execution: WorkflowExecution,
    stepExecution: StepExecution,
    message: string,
  ): Promise<void> {
    const now = new Date();
    stepExecution.status = WorkflowExecutionStatus.FAILED;
    stepExecution.error = message;
    stepExecution.completedAt = now;
    stepExecution.leaseExpiresAt = null;
    stepExecution.workerId = null;
    await stepExecution.save();

    execution.status = WorkflowExecutionStatus.FAILED;
    execution.completedAt = now;
    await execution.save();
  }

  private async finalizeExecution(
    execution: WorkflowExecution,
    allStepExecutions: StepExecution[],
  ): Promise<void> {
    const unroutedFailure = allStepExecutions.find(
      (se) =>
        se.status === WorkflowExecutionStatus.FAILED &&
        typeof se.workflowStep?.config?.onFailureStepOrder !== 'number',
    );

    if (unroutedFailure) {
      execution.status = WorkflowExecutionStatus.FAILED;
      execution.completedAt = new Date();
      await execution.save();
      throw new Error(
        `Workflow execution ${execution.id} failed due to failed step ${unroutedFailure.id}`,
      );
    }

    const completedSteps = allStepExecutions.filter(
      (se) => se.status === WorkflowExecutionStatus.COMPLETED,
    );

    let finalOutput: Record<string, unknown> | null = null;
    if (completedSteps.length === 1) {
      finalOutput = completedSteps[0].output ?? null;
    } else if (completedSteps.length > 1) {
      const stepsMap: Record<string, unknown> = {};
      for (const se of completedSteps) {
        stepsMap[String(se.workflowStep.stepOrder)] = se.output;
      }
      finalOutput = {
        ...completedSteps[completedSteps.length - 1].output,
        steps: stepsMap,
      };
    }

    execution.status = WorkflowExecutionStatus.COMPLETED;
    execution.output = finalOutput;
    execution.currentStepId = null;
    execution.completedAt = new Date();
    await execution.save();
  }

  private resolveNextStepOrder(
    stepConfig: Record<string, unknown>,
    output: Record<string, unknown>,
    stepType?: WorkFlowStepsType,
  ): number | null {
    if (stepConfig.condition && typeof stepConfig.condition === 'object') {
      const cond = stepConfig.condition as BranchConditionConfig;
      const actual = cond.field
        ? this.getNestedValue(output, cond.field)
        : stepType === WorkFlowStepsType.CONDITION
          ? output.matched
          : output;
      const matched = this.evaluateCondition(
        actual,
        cond.operator ?? 'truthy',
        cond.value,
      );
      if (matched && typeof cond.trueStepOrder === 'number') {
        return cond.trueStepOrder;
      }
      if (!matched && typeof cond.falseStepOrder === 'number') {
        return cond.falseStepOrder;
      }
    }

    if (typeof stepConfig.nextStepOrder === 'number') {
      return stepConfig.nextStepOrder;
    }

    return null;
  }

  private async skipUntakenConditionBranch(
    allStepExecutions: StepExecution[],
    stepConfig: Record<string, unknown>,
    chosenStepOrder: number,
  ): Promise<void> {
    if (!stepConfig.condition || typeof stepConfig.condition !== 'object') {
      return;
    }
    const cond = stepConfig.condition as BranchConditionConfig;
    const branchOrders = [cond.trueStepOrder, cond.falseStepOrder].filter(
      (order): order is number =>
        typeof order === 'number' && order !== chosenStepOrder,
    );

    for (const order of branchOrders) {
      const target = allStepExecutions.find(
        (se) =>
          se.workflowStep.stepOrder === order &&
          se.status === WorkflowExecutionStatus.PENDING,
      );
      if (target) {
        target.status = WorkflowExecutionStatus.SKIPPED;
        target.completedAt = new Date();
        await target.save();
      }
    }
  }

  private getNestedValue(obj: Record<string, unknown>, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, key) => {
      if (acc !== null && typeof acc === 'object' && key in acc) {
        return (acc as Record<string, unknown>)[key];
      }
      return undefined;
    }, obj);
  }

  private evaluateCondition(
    actual: unknown,
    operator: string,
    expected: unknown,
  ): boolean {
    switch (operator) {
      case 'eq':
        return actual === expected;
      case 'neq':
        return actual !== expected;
      case 'gt':
        return Number(actual) > Number(expected);
      case 'gte':
        return Number(actual) >= Number(expected);
      case 'lt':
        return Number(actual) < Number(expected);
      case 'lte':
        return Number(actual) <= Number(expected);
      case 'truthy':
      default:
        return Boolean(actual);
    }
  }

  private async skipIntermediateSteps(
    allStepExecutions: StepExecution[],
    currentOrder: number,
    targetOrder: number,
  ): Promise<void> {
    for (const se of allStepExecutions) {
      const order = se.workflowStep.stepOrder;
      if (
        order > currentOrder &&
        order < targetOrder &&
        se.status === WorkflowExecutionStatus.PENDING
      ) {
        se.status = WorkflowExecutionStatus.SKIPPED;
        se.completedAt = new Date();
        await se.save();
      }
    }
  }

  private async skipRemainingSteps(
    allStepExecutions: StepExecution[],
    currentOrder: number,
  ): Promise<void> {
    for (const se of allStepExecutions) {
      if (
        se.workflowStep.stepOrder > currentOrder &&
        se.status === WorkflowExecutionStatus.PENDING
      ) {
        se.status = WorkflowExecutionStatus.SKIPPED;
        se.completedAt = new Date();
        await se.save();
      }
    }
  }
}
