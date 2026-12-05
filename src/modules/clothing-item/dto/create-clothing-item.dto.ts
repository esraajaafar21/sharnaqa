import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ClothingStatus } from '../../../generated/prisma/client.js';

export class CreateClothingItemDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  category: string;

  @IsString()
  @IsNotEmpty()
  size: string;

  @IsString()
  @IsNotEmpty()
  condition: string;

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
