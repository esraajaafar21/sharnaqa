import { Module } from '@nestjs/common';

import { DeliveryAreaController } from './delivery-area.controller.js';
import { DeliveryAreaService } from './delivery-area.service.js';

@Module({
  controllers: [DeliveryAreaController],
  providers: [DeliveryAreaService],
  exports: [DeliveryAreaService],
})
export class DeliveryAreaModule {}