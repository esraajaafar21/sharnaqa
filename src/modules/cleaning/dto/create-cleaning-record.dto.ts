
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
} from 'class-validator';
import { CleaningStatus } from '../../../generated/prisma/client.js';

export class CreateCleaningRecordDto {
  @IsInt()
  @IsPositive()
  clothingItemId: number;

  @IsString()
  @IsNotEmpty()
  method: string;

  @IsDateString()
  cleanedAt: string;

  @IsEnum(CleaningStatus)
  status: CleaningStatus;
}
