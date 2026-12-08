
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';
import { SubscriptionsQueryDto } from './dto/subscriptions-query.dto.js';
import { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ==================== FIND ALL ====================

  async findAll(userId: number, dto: SubscriptionsQueryDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;

    const where: Prisma.SubscriptionWhereInput = {
      userId,
      ...(dto.status && {
        status: dto.status,
      }),
      ...(dto.childId && {
        childId: dto.childId,
      }),
    };

    const [subscriptions, total] = await this.prisma.$transaction([
      this.prisma.subscription.findMany({
        where,
        select: {
          id: true,
          childId: true,
          planId: true,
          status: true,
          startDate: true,
          endDate: true,
          pausedAt: true,
          createdAt: true,
          updatedAt: true,

          child: {
            select: {
              id: true,
              name: true,
            },
          },

          plan: {
            select: {
              id: true,
              name: true,
              monthlyPrice: true,
              itemsCount: true,
              durationMonths: true,
            },
          },

          monthlyPayments: {
            orderBy: {
              cycleNumber: 'asc',
            },
            select: {
              id: true,
              cycleNumber: true,
              amount: true,
              dueAt: true,
              status: true,
              paidAt: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip: (page - 1) * limit,
        take: limit,
      }),

      this.prisma.subscription.count({
        where,
      }),
    ]);

    return {
      data: subscriptions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ==================== FIND ONE ====================

  async findOne(userId: number, subscriptionId: number) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        id: subscriptionId,
        userId,
      },
      select: {
        id: true,
        childId: true,
        planId: true,
        status: true,
        startDate: true,
        endDate: true,
        pausedAt: true,
        createdAt: true,
        updatedAt: true,

        child: {
          select: {
            id: true,
            name: true,
            birthDate: true,
            height: true,
            stylePrefs: true,
          },
        },

        plan: {
          select: {
            id: true,
            name: true,
            monthlyPrice: true,
            itemsCount: true,
            durationMonths: true,
          },
        },

        monthlyPayments: {
          orderBy: {
            cycleNumber: 'asc',
          },
          select: {
            id: true,
            cycleNumber: true,
            amount: true,
            dueAt: true,
            status: true,
            paidAt: true,
          },
        },
      },
    });

    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    return subscription;
  }

  // ==================== PAY MONTHLY PAYMENT ====================

  async payMonthlyPayment(
    userId: number,
    subscriptionId: number,
    paymentId: number,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const subscription = await tx.subscription.findFirst({
          where: {
            id: subscriptionId,
            userId,
          },
          select: {
            id: true,
            status: true,
            endDate: true,
            plan: {
              select: {
                durationMonths: true,
              },
            },
          },
        });

        if (!subscription) {
          throw new NotFoundException('Subscription not found');
        }

        if (subscription.status !== 'ACTIVE') {
          throw new BadRequestException(
            'Only active subscriptions can be paid',
          );
        }

        const today = this.getTodayDate();

        if (today >= subscription.endDate) {
          throw new BadRequestException(
            'Subscription has expired',
          );
        }

        const monthlyPayment =
          await tx.subscriptionMonthlyPayment.findFirst({
            where: {
              id: paymentId,
              subscriptionId,
            },
          });

        if (!monthlyPayment) {
          throw new NotFoundException(
            'Monthly payment not found',
          );
        }

        if (
          monthlyPayment.cycleNumber >
          subscription.plan.durationMonths
        ) {
          throw new BadRequestException(
            'Invalid subscription payment cycle',
          );
        }

        if (monthlyPayment.status !== 'PENDING') {
          throw new BadRequestException(
            'This monthly payment has already been paid',
          );
        }

        if (monthlyPayment.dueAt > today) {
          throw new BadRequestException(
            'This monthly payment is not due yet',
          );
        }

        // Do not allow paying a later cycle before previous cycles.
        const unpaidPreviousPayments =
          await tx.subscriptionMonthlyPayment.count({
            where: {
              subscriptionId,
              cycleNumber: {
                lt: monthlyPayment.cycleNumber,
              },
              status: 'PENDING',
            },
          });

        if (unpaidPreviousPayments > 0) {
          throw new BadRequestException(
            'Previous subscription payments must be paid first',
          );
        }

        // Mark the payment as paid conditionally.
        const paymentUpdate =
          await tx.subscriptionMonthlyPayment.updateMany({
            where: {
              id: paymentId,
              subscriptionId,
              status: 'PENDING',
            },
            data: {
              status: 'PAID',
              paidAt: new Date(),
            },
          });

        if (paymentUpdate.count === 0) {
          throw new BadRequestException(
            'This monthly payment has already been paid',
          );
        }

        // Deduct the amount only if the wallet has enough balance.
        const walletUpdate = await tx.user.updateMany({
          where: {
            id: userId,
            walletBalance: {
              gte: monthlyPayment.amount,
            },
          },
          data: {
            walletBalance: {
              decrement: monthlyPayment.amount,
            },
          },
        });

        if (walletUpdate.count === 0) {
          throw new BadRequestException(
            'Insufficient wallet balance',
          );
        }

        // Record this monthly payment in the wallet history.
        const walletTransaction =
          await tx.walletTransaction.create({
            data: {
              userId,
              amount: monthlyPayment.amount,
              type: 'DEBIT',
              refType: 'SUBSCRIPTION',
              refId: subscriptionId,
              subscriptionMonthlyPaymentId: paymentId,
            },
          });

        const updatedPayment =
          await tx.subscriptionMonthlyPayment.findUnique({
            where: {
              id: paymentId,
            },
          });

        const updatedUser = await tx.user.findUnique({
          where: {
            id: userId,
          },
          select: {
            walletBalance: true,
          },
        });

        return {
          message: 'Monthly subscription payment completed successfully',
          payment: updatedPayment,
          walletBalance: updatedUser?.walletBalance,
          walletTransaction,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // ==================== PAUSE ====================

  async pause(userId: number, subscriptionId: number) {
    return this.prisma.$transaction(
      async (tx) => {
        const subscription = await tx.subscription.findFirst({
          where: {
            id: subscriptionId,
            userId,
          },
          select: {
            id: true,
            status: true,
          },
        });

        if (!subscription) {
          throw new NotFoundException('Subscription not found');
        }

        if (subscription.status !== 'ACTIVE') {
          throw new BadRequestException(
            'Only active subscriptions can be paused',
          );
        }

        const pausedAt = new Date();

        const result = await tx.subscription.updateMany({
          where: {
            id: subscriptionId,
            userId,
            status: 'ACTIVE',
          },
          data: {
            status: 'PAUSED',
            pausedAt,
          },
        });

        if (result.count === 0) {
          throw new BadRequestException(
            'Subscription status has changed. Please try again',
          );
        }

        return tx.subscription.findUnique({
          where: {
            id: subscriptionId,
          },
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            pausedAt: true,
            updatedAt: true,
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // ==================== RESUME ====================

  async resume(userId: number, subscriptionId: number) {
    return this.prisma.$transaction(
      async (tx) => {
        const subscription = await tx.subscription.findFirst({
          where: {
            id: subscriptionId,
            userId,
          },
          select: {
            id: true,
            status: true,
            pausedAt: true,
            endDate: true,
          },
        });

        if (!subscription) {
          throw new NotFoundException('Subscription not found');
        }

        if (subscription.status !== 'PAUSED') {
          throw new BadRequestException(
            'Only paused subscriptions can be resumed',
          );
        }

        if (!subscription.pausedAt) {
          throw new BadRequestException(
            'Subscription pause date is missing',
          );
        }

        const now = new Date();

        // Any partial day is counted as one day.
        const pausedDuration =
          now.getTime() - subscription.pausedAt.getTime();

        const pausedDays = Math.ceil(
          pausedDuration / (1000 * 60 * 60 * 24),
        );

        const newEndDate = new Date(subscription.endDate);

        newEndDate.setUTCDate(
          newEndDate.getUTCDate() + pausedDays,
        );

        const result = await tx.subscription.updateMany({
          where: {
            id: subscriptionId,
            userId,
            status: 'PAUSED',
            pausedAt: subscription.pausedAt,
          },
          data: {
            status: 'ACTIVE',
            endDate: newEndDate,
            pausedAt: null,
          },
        });

        if (result.count === 0) {
          throw new BadRequestException(
            'Subscription status has changed. Please try again',
          );
        }

        // Shift all unpaid monthly payment dates by the pause duration.
        const pendingPayments =
          await tx.subscriptionMonthlyPayment.findMany({
            where: {
              subscriptionId,
              status: 'PENDING',
            },
            select: {
              id: true,
              dueAt: true,
            },
          });

        for (const payment of pendingPayments) {
          const newDueAt = new Date(payment.dueAt);

          newDueAt.setUTCDate(
            newDueAt.getUTCDate() + pausedDays,
          );

          await tx.subscriptionMonthlyPayment.update({
            where: {
              id: payment.id,
            },
            data: {
              dueAt: newDueAt,
            },
          });
        }

        return tx.subscription.findUnique({
          where: {
            id: subscriptionId,
          },
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            pausedAt: true,
            updatedAt: true,
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // ==================== CANCEL ====================

  async cancel(userId: number, subscriptionId: number) {
    const subscription = await this.findSubscription(
      userId,
      subscriptionId,
    );

    if (subscription.status === 'CANCELLED') {
      throw new BadRequestException(
        'Subscription is already cancelled',
      );
    }

    if (subscription.status === 'EXPIRED') {
      throw new BadRequestException(
        'Expired subscriptions cannot be cancelled',
      );
    }

    return this.prisma.subscription.update({
      where: {
        id: subscriptionId,
      },
      data: {
        status: 'CANCELLED',
        pausedAt: null,
      },
      select: {
        id: true,
        status: true,
        startDate: true,
        endDate: true,
        pausedAt: true,
        updatedAt: true,
      },
    });
  }

  // ==================== PRIVATE ====================

  private async findSubscription(
    userId: number,
    subscriptionId: number,
  ) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        id: subscriptionId,
        userId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    return subscription;
  }

  private getTodayDate(): Date {
    const today = new Date();

    today.setUTCHours(0, 0, 0, 0);

    return today;
  }
}
