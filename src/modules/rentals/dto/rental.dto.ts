import { Type } from 'class-transformer';
import {
  IsDate,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto.js';
import { RentalStatus } from '../../../generated/prisma/enums.js';
import { CLOTHING_CATEGORIES } from '../../../common/constants/catalog.js';

export class CreateRentalDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  clothingItemId: number;

  @Type(() => Date)
  @IsDate()
  startDate: Date;

  @Type(() => Date)
  @IsDate()
  endDate: Date;
}

// Admin books a rental for a customer who pays in the store.
export class AdminCreateRentalDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  clothingItemId: number;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class RentalQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(RentalStatus)
  status?: RentalStatus;

  // Admin list only: item name, customer name or phone.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  // Admin list only: item category ("occasion type" filter).
  @IsOptional()
  @IsIn(CLOTHING_CATEGORIES)
  category?: string;
}
