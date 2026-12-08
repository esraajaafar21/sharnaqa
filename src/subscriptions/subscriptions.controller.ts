
import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';

import type { Request } from 'express';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { AuthenticatedUser } from '../auth/jwt.strategy.js';
import { SubscriptionsQueryDto } from './dto/subscriptions-query.dto.js';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Req() request: AuthenticatedRequest,
    @Query() query: SubscriptionsQueryDto,
  ) {
    return this.subscriptionsService.findAll(
      request.user.userId,
      query,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.subscriptionsService.findOne(
      request.user.userId,
      id,
    );
  }

  // ==================== PAY MONTHLY PAYMENT ====================

  @UseGuards(JwtAuthGuard)
  @Post(':id/monthly-payments/:paymentId/pay')
  payMonthlyPayment(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('paymentId', ParseIntPipe) paymentId: number,
  ) {
    return this.subscriptionsService.payMonthlyPayment(
      request.user.userId,
      id,
      paymentId,
    );
  }

  // ==================== PAUSE ====================

  @UseGuards(JwtAuthGuard)
  @Patch(':id/pause')
  pause(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.subscriptionsService.pause(
      request.user.userId,
      id,
    );
  }

  // ==================== RESUME ====================

  @UseGuards(JwtAuthGuard)
  @Patch(':id/resume')
  resume(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.subscriptionsService.resume(
      request.user.userId,
      id,
    );
  }

  // ==================== CANCEL ====================

  @UseGuards(JwtAuthGuard)
  @Patch(':id/cancel')
  cancel(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.subscriptionsService.cancel(
      request.user.userId,
      id,
    );
  }
}
