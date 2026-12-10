import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsPositive } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { SizeExchangeStatus } from '../../generated/prisma/enums.js';

export class AdminExchangesQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(SizeExchangeStatus)
  status?: SizeExchangeStatus;
}

export class CompleteExchangeDto {
  // The replacement box sent to the customer, if one was created.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  newBoxId?: number;
}
