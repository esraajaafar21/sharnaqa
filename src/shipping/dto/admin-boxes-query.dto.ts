import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { BoxStatus } from '../../generated/prisma/enums.js';

export class AdminBoxesQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(BoxStatus)
  status?: BoxStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  planId?: number;

  // Box id (also "#SH-1042"), parent name or child name.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  // Boxes created in this month.
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'month must be in the format YYYY-MM',
  })
  month?: string;
}

