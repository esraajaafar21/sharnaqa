import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

import { PaymentsService } from './payments.service.js';
import { CreateMockTopUpDto } from './dto/create-mock-top-up.dto..js';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
  ) {}

  // POST /api/payments/mock/top-up
  @Post('mock/top-up')
  createMockTopUp(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateMockTopUpDto,
  ) {
    return this.paymentsService.createMockTopUp(
      request.user.userId,
      dto,
    );
  }

  // POST /api/payments/:id/mock-confirm
  @Post(':id/mock-confirm')
  confirmMockTopUp(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.paymentsService.confirmMockTopUp(
      request.user.userId,
      id,
    );
  }
}