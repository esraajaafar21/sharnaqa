import { Type } from 'class-transformer';

import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_COLORS,
} from '../../../common/constants/catalog.js';

export class ApproveTradeInDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  // Optional when the trade-in already has a category.
  @IsOptional()
  @IsIn(CLOTHING_CATEGORIES)
  category?: string;

  // Defaults to the trade-in colour.
  @IsOptional()
  @IsIn(CLOTHING_COLORS)
  color?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  salePrice: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  rentPrice: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  creditValue: number;
}
