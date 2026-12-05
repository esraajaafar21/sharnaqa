
import {
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateTradeInDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description: string;
}
