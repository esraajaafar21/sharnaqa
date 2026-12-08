import { IsDateString } from 'class-validator';

export class SchedulePickupDto {
  @IsDateString()
  scheduledAt: string;
}