
import { Module } from '@nestjs/common';

import { AuthModule } from '../../auth/auth.module.js';
import { TradeInService } from './trade-in.service.js';
import { TradeInController } from './trade-in.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [TradeInController],
  providers: [TradeInService],
})
export class TradeInModule {}
