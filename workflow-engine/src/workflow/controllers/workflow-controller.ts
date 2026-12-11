import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CreateWorkflowDto } from '../dto/create-workflow-dto';
import { WorkflowService } from '../services/workflow.service';
import { ExecuteWorkflowDto } from '../dto/execute-workflow-dto';

@Controller('workflows')
export class WorkflowController {
  constructor(private readonly workflowService: WorkflowService) {}

  @Post()
  async createWorkflow(@Body() dto: CreateWorkflowDto) {
    return this.workflowService.createWorkflow(dto);
  }

  @Get()
  async listWorkflows() {
    return this.workflowService.listWorkflows();
  }

  @Get('executions/:executionId')
  async getExecutionById(
    @Param('executionId', ParseIntPipe) executionId: number,
  ) {
    return this.workflowService.getExecutionById(executionId);
  }

  @Post('executions/:executionId/retry')
  async retryExecution(
    @Param('executionId', ParseIntPipe) executionId: number,
  ) {
    return this.workflowService.retryExecution(executionId);
  }

  @Post('executions/:executionId/cancel')
  async cancelExecution(
    @Param('executionId', ParseIntPipe) executionId: number,
  ) {
    return this.workflowService.cancelExecution(executionId);
  }

  @Get(':workflowId')
  async getWorkflowById(@Param('workflowId', ParseIntPipe) workflowId: number) {
    return this.workflowService.getWorkflowById(workflowId);
  }

  @Put(':workflowId')
  async updateWorkflow(
    @Param('workflowId', ParseIntPipe) workflowId: number,
    @Body() dto: CreateWorkflowDto,
  ) {
    return this.workflowService.updateWorkflow(workflowId, dto);
  }

  @Post(':workflowId/execute')
  async executeWorkflow(
    @Param('workflowId', ParseIntPipe) workflowId: number,
    @Body() dto: ExecuteWorkflowDto,
  ) {
    return this.workflowService.executeWorkflow(workflowId, dto);
  }

  @Get(':workflowId/executions')
  async listExecutions(@Param('workflowId', ParseIntPipe) workflowId: number) {
    return this.workflowService.listExecutions(workflowId);
  }

  @Get(':workflowId/schedules')
  async listSchedules(@Param('workflowId', ParseIntPipe) workflowId: number) {
    return this.workflowService.listSchedules(workflowId);
  }

  @Delete(':workflowId/schedules/:schedulerId')
  async deleteSchedule(
    @Param('workflowId', ParseIntPipe) workflowId: number,
    @Param('schedulerId') schedulerId: string,
  ) {
    return this.workflowService.deleteSchedule(workflowId, schedulerId);
  }
}
