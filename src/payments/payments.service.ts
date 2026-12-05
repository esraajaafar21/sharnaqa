
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Inject,
} from '@nestjs/common';

import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

import { PrismaService } from '../prisma/prismaService.js';

import {
  PaymentStatus,
  ReferenceType,
  WalletTransactionType,
} from '../generated/prisma/enums.js';

import { Prisma } from '../generated/prisma/client.js';
import { CreateMockTopUpDto } from './dto/create-mock-top-up.dto..js';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,

    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,
  ) {}

  private checkMockEnvironment() {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException(
        'Mock payments are disabled in production',
      );
    }
  }

  async createMockTopUp(
    userId: number,
    dto: CreateMockTopUpDto,
  ) {
    this.checkMockEnvironment();

    const existingPayment = await this.prisma.payment.findUnique({
      where: {
        idempotencyKey: dto.idempotencyKey,
      },
    });

    if (existingPayment) {
      return this.validateExistingPayment(
        existingPayment,
        userId,
        dto.amount,
      );
    }

    try {
      return await this.prisma.payment.create({
        data: {
          userId,
          amount: dto.amount,
          type: 'WALLET_TOP_UP',
          status: PaymentStatus.PENDING,
          refType: ReferenceType.WALLET_TOP_UP,
          refId: null,
          idempotencyKey: dto.idempotencyKey,
          paidAt: null,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const payment = await this.prisma.payment.findUnique({
          where: {
            idempotencyKey: dto.idempotencyKey,
          },
        });

        if (payment) {
          return this.validateExistingPayment(
            payment,
            userId,
            dto.amount,
          );
        }
      }

      throw error;
    }
  }

  private validateExistingPayment(
    payment: {
      userId: number;
      amount: Prisma.Decimal;
      type: string;
    },
    userId: number,
    amount: number,
  ) {
    if (
      payment.userId !== userId ||
      !payment.amount.equals(amount) ||
      payment.type !== 'WALLET_TOP_UP'
    ) {
      throw new ConflictException(
        'Idempotency key already used',
      );
    }

    return payment;
  }

  async confirmMockTopUp(
    userId: number,
    paymentId: number,
  ) {
    this.checkMockEnvironment();

    const result = await this.prisma.$transaction(
      async (tx) => {
        const payment = await tx.payment.findFirst({
          where: {
            id: paymentId,
            userId,
            type: 'WALLET_TOP_UP',
          },
        });

        if (!payment) {
          throw new NotFoundException('Payment not found');
        }

        if (payment.status === PaymentStatus.PAID) {
          return {
            payment,
            alreadyConfirmed: true,
            walletBalance: undefined,
          };
        }

        if (payment.status !== PaymentStatus.PENDING) {
          throw new BadRequestException(
            'Payment cannot be confirmed',
          );
        }

        const claimed = await tx.payment.updateMany({
          where: {
            id: paymentId,
            userId,
            status: PaymentStatus.PENDING,
          },
          data: {
            status: PaymentStatus.PAID,
            paidAt: new Date(),
            refId: paymentId,
          },
        });

        if (claimed.count !== 1) {
          throw new ConflictException(
            'Payment has already been processed',
          );
        }

        const updatedUser = await tx.user.update({
          where: { id: userId },
          data: {
            walletBalance: {
              increment: payment.amount,
            },
          },
          select: {
            walletBalance: true,
          },
        });

        await tx.walletTransaction.create({
          data: {
            userId,
            amount: payment.amount,
            type: WalletTransactionType.CREDIT,
            refType: ReferenceType.WALLET_TOP_UP,
            refId: paymentId,
          },
        });

        const updatedPayment =
          await tx.payment.findUniqueOrThrow({
            where: { id: paymentId },
          });

        return {
          payment: updatedPayment,
          alreadyConfirmed: false,
          walletBalance: updatedUser.walletBalance,
        };
      },
    );

    if (!result.alreadyConfirmed) {
      await this.cacheManager.del(`user-profile-${userId}`);
      await this.cacheManager.del(`user-wallet-${userId}`);
    }

    return {
      message: result.alreadyConfirmed
        ? 'Payment was already confirmed'
        : 'Mock payment confirmed successfully',
      payment: result.payment,
      ...(result.walletBalance !== undefined && {
        walletBalance: result.walletBalance,
      }),
    };
  }
}
