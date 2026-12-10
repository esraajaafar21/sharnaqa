import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreatePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10_000_000)
  monthlyPrice: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  itemsCount: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
  @IsInt()
@IsIn([6, 12, 24])
durationMonths: number;
}

export class UpdatePlanDto extends PartialType(CreatePlanDto) {}
