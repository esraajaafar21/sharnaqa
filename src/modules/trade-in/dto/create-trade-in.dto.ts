import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ChildClothingSize, ClothingCondition } from '../../../generated/prisma/enums.js';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_COLORS,
} from '../../../common/constants/catalog.js';

// Multipart forms send an empty field as "". Treat it, and blank text,
// as "not sent" so the optional fields stay optional.
const emptyToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class CreateTradeInDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description: string;

  @IsEnum(ChildClothingSize)
  size: ChildClothingSize;

  @IsEnum(ClothingCondition)
  condition: ClothingCondition;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CLOTHING_CATEGORIES)
  category?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CLOTHING_COLORS)
  color?: string;
}
