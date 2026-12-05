import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  Min,
  ValidateIf,
} from 'class-validator';

import { CartItemType } from '../../generated/prisma/enums.js';

export class AddCartItemDto {
  @IsEnum(CartItemType)
  type: CartItemType;

  @ValidateIf((o) => o.type === CartItemType.PURCHASE ||
    o.type === CartItemType.RENTAL)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  clothingItemId?: number;

  @ValidateIf((o) => o.type === CartItemType.SUBSCRIPTION)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  planId?: number;

  @ValidateIf((o) => o.type === CartItemType.SUBSCRIPTION)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  childId?: number;

  @ValidateIf((o) => o.type === CartItemType.RENTAL)
  @IsDateString()
  startDate?: string;

  @ValidateIf((o) => o.type === CartItemType.RENTAL)
  @IsDateString()
  endDate?: string;
}
