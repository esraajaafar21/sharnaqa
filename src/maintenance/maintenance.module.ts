import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';
import { MaintenanceService } from './maintenance.service.js';
import { RentalsModule } from '../modules/rentals/rentals.module.js';

@Module({
  imports: [PrismaModule, RentalsModule],
  providers: [MaintenanceService],
})
export class MaintenanceModule {}