import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prismaService.js';
import { WalletTransactionsQueryDto } from './dto/wallet-transactions-query.dto.js';
import { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async getTransactions(
    userId: number,
    dto: WalletTransactionsQueryDto,
  ) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;

    const where: Prisma.WalletTransactionWhereInput = {
      userId,
      ...(dto.type && { type: dto.type }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.walletTransaction.findMany({
        where,
       orderBy: [
  { transactedAt: 'desc' },
  { id: 'desc' },
],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          amount: true,
          type: true,
          refType: true,
          refId: true,
          transactedAt: true,
        },
      }),

      this.prisma.walletTransaction.count({
        where,
      }),
    ]);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}