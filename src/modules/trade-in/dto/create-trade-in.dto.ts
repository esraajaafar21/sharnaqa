import {
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { ChildClothingSize, ClothingCondition } from '../../../generated/prisma/enums.js';

export class CreateTradeInDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description: string;

  @IsEnum(ChildClothingSize)
  size: ChildClothingSize;

  @IsEnum(ClothingCondition)
  condition: ClothingCondition;
}