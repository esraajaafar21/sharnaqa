import {
  IsNumber,
  IsString,
  IsNotEmpty,
  Min,
  MaxLength,
} from 'class-validator';

export class CreateMockTopUpDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  amount: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey: string;
}