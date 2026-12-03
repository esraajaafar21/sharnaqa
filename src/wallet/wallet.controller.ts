import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

import { WalletService } from './wallet.service.js';
import { WalletTransactionsQueryDto } from './dto/wallet-transactions-query.dto.js';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
  ) {}

  // GET /api/wallet/transactions
  @Get('transactions')
  getTransactions(
    @Req() request: AuthenticatedRequest,
    @Query() query: WalletTransactionsQueryDto,
  ) {
    return this.walletService.getTransactions(
      request.user.userId,
      query,
    );
  }
}