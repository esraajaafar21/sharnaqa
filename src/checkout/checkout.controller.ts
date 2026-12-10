import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { CheckoutService } from './checkout.service.js';
import { CheckoutDto } from './dto/checkout.dto.js';

@Controller('checkout')
@UseGuards(JwtAuthGuard)
export class CheckoutController {
  constructor(
    private readonly checkoutService: CheckoutService,
  ) {}

  @Post()
  checkout(
    @Body() dto: CheckoutDto,
    @Req() req: any,
  ) {
    return this.checkoutService.checkout(
      req.user,
      dto,
    );
  }

  // Declared before ':checkoutId' so "mine" is not parsed as an id.
  @Get('mine')
  listMine(
    @Query() query: PaginationDto,
    @Req() req: any,
  ) {
    return this.checkoutService.listMine(
      req.user,
      query,
    );
  }

  @Get(':checkoutId')
  getCheckout(
    @Param('checkoutId', ParseIntPipe) checkoutId: number,
    @Req() req: any,
  ) {
    return this.checkoutService.getCheckout(
      req.user,
      checkoutId,
    );
  }

  @Post(':checkoutId/cancel')
  cancelCheckout(
    @Param('checkoutId', ParseIntPipe) checkoutId: number,
    @Req() req: any,
  ) {
    return this.checkoutService.cancelCheckout(
      req.user,
      checkoutId,
    );
  }

  @Post(':checkoutId/confirm')
  confirmCheckout(
    @Param('checkoutId', ParseIntPipe) checkoutId: number,
    @Req() req: any,
  ) {
    return this.checkoutService.confirmCheckout(
      req.user,
      checkoutId,
    );
  }
}
