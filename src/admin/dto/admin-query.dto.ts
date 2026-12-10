import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import {
  OrderStatus,
  SubscriptionStatus,
  TradeInStatus,
} from '../../generated/prisma/enums.js';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_SIZES,
} from '../../common/constants/catalog.js';
import { ADMIN_PURCHASE_STATUSES } from '../../purchase/purchase-rules.js';
import type { AdminPurchaseStatus } from '../../purchase/purchase-rules.js';

export class AdminSearchQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminSubscriptionsQueryDto extends AdminSearchQueryDto {
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  planId?: number;
}

export class AdminPurchasesQueryDto extends AdminSearchQueryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;
}

export class AdminTradeInsQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(TradeInStatus)
  status?: TradeInStatus;
}

export class AvailableItemsQueryDto extends AdminSearchQueryDto {
  @IsOptional()
  @IsIn(CLOTHING_SIZES)
  size?: string;

  @IsOptional()
  @IsIn(CLOTHING_CATEGORIES)
  category?: string;
}

export class UpdatePurchaseStatusDto {
  @IsIn(ADMIN_PURCHASE_STATUSES)
  status: AdminPurchaseStatus;
}
