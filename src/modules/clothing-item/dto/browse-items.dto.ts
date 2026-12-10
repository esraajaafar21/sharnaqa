import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto.js';
import {
  CATALOG_MODES,
  CATALOG_SORTS,
  CLOTHING_CATEGORIES,
  CLOTHING_COLORS,
  CLOTHING_CONDITIONS,
  CLOTHING_SIZES,
} from '../../../common/constants/catalog.js';
import type {
  CatalogMode,
  CatalogSort,
} from '../../../common/constants/catalog.js';

export class CatalogModeDto {
  @IsOptional()
  @IsIn(CATALOG_MODES)
  mode?: CatalogMode;
}

// Public catalog browsing (only AVAILABLE items are ever returned)
export class BrowseItemsDto extends PaginationDto {
  @IsOptional()
  @IsIn(CLOTHING_CATEGORIES)
  category?: string;

  @IsOptional()
  @IsIn(CLOTHING_SIZES)
  size?: string;

  @IsOptional()
  @IsIn(CLOTHING_CONDITIONS)
  condition?: string;

  @IsOptional()
  @IsIn(CLOTHING_COLORS)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsIn(CATALOG_MODES)
  mode?: CatalogMode;

  @IsOptional()
  @IsIn(CATALOG_SORTS)
  sort?: CatalogSort;
}
