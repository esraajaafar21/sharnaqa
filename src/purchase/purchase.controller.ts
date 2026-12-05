
import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { PurchaseService } from './purchase.service.js';
import { PurchaseQueryDto } from './dto/purchase-query.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@Controller('purchases')
@UseGuards(JwtAuthGuard)
export class PurchaseController {
  constructor(
    private readonly purchaseService: PurchaseService,
  ) {}

  @Get()
  findMine(
    @Req() req: any,
    @Query() query: PurchaseQueryDto,
  ) {
    return this.purchaseService.findMine(
      req.user.userId,
      query,
    );
  }

  @Get(':id')
  findOne(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.purchaseService.findOne(
      req.user.userId,
      id,
    );
  }
}
