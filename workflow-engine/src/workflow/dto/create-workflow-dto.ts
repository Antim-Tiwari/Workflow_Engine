import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WorkFlowStepsType } from '../../constant';

class CreateWorkflowStepDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(WorkFlowStepsType)
  type: WorkFlowStepsType;

  @IsInt()
  @Min(1)
  stepOrder: number;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;
}

export class CreateWorkflowDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateWorkflowStepDto)
  steps: CreateWorkflowStepDto[];
}
