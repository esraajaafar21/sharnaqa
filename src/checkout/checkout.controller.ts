import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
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