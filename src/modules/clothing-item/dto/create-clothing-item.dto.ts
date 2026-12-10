import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import { Type } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';
import {
  ChildClothingSize,
  ClothingCondition,
  ClothingStatus,
} from '../../../generated/prisma/enums.js';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_COLORS,
} from '../../../common/constants/catalog.js';

export class CreateClothingItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand?: string;

  @IsOptional()
  @IsIn(CLOTHING_COLORS)
  color?: string;

  @IsIn(CLOTHING_CATEGORIES)
  category: string;

  @IsEnum(ChildClothingSize)
  size: ChildClothingSize;

  @IsEnum(ClothingCondition)
  condition: ClothingCondition;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  salePrice: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  rentPrice: number;

  @IsOptional()
  @IsEnum(ClothingStatus)
  status?: ClothingStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  sourceTradeInId?: number;
}

export class UpdateClothingItemDto extends PartialType(
  CreateClothingItemDto,
) {}
