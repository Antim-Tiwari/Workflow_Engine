import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { WorkflowController } from './controllers/workflow-controller';
import { WorkflowService } from './services/workflow.service';
import { Workflow } from './models/workflow-model';
import { WorkflowSteps } from './models/workflow-step-model';
import { WorkflowProcessor } from './workflow.processor';
import { QueueModule } from 'src/queue/queue.module';
import { WorkflowExecution } from './models/workflow-execution.model';
import { StepExecution } from './models/step-execution.model';
import { OutboxEvent } from './models/outbox-event.model';
import { WorkflowSchedule } from './models/workflow-schedule.model';
import { StepExecutorService } from './services/step-executor.service';
import { OutboxReconcilerService } from './services/outbox-reconciler.service';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Workflow,
      WorkflowSteps,
      WorkflowExecution,
      StepExecution,
      OutboxEvent,
      WorkflowSchedule,
    ]),
    QueueModule,
  ],
  controllers: [WorkflowController],
  providers: [
    WorkflowService,
    WorkflowProcessor,
    StepExecutorService,
    OutboxReconcilerService,
  ],
})
export class WorkflowModule {}
