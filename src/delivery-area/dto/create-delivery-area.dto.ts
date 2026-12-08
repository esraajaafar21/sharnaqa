import {
  IsNumber,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDeliveryAreaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  governorate: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  area: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  shippingFee: number;
}