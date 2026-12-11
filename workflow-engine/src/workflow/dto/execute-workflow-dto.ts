import { IsInt, IsObject, IsOptional, IsString, Min } from 'class-validator';

export class ExecuteWorkflowDto {
  @IsOptional()
  @IsObject()
  input?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  delayMs?: number;

  @IsOptional()
  @IsString()
  cron?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
