import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  ClothingCondition,
  ClothingStatus,
} from '../../../generated/prisma/enums.js';
import { PaginationDto } from '../../../common/dto/pagination.dto.js';
import { CLOTHING_CONDITIONS } from '../../../common/constants/catalog.js';

export class ItemQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(ClothingStatus)
  status?: ClothingStatus;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  size?: string;

  // Same values as the catalog condition filter.
  @IsOptional()
  @IsIn(CLOTHING_CONDITIONS)
  condition?: ClothingCondition;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
