
import { Module } from '@nestjs/common';

import { ClothingItemController } from './clothing-item.controller.js';
import { ClothingItemService } from './clothing-item.service.js';
import { AuthModule } from '../../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [ClothingItemController],
  providers: [ClothingItemService],
})
export class ClothingItemModule {}
