import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  CheckoutStatus,
  InventoryHoldStatus,
  OrderStatus,
  RentalStatus,
  SubscriptionStatus,
} from '../generated/prisma/enums.js';

import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prismaService.js';
import { RentalsService } from '../modules/rentals/rentals.service.js';

@Injectable()
export class MaintenanceService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rentals: RentalsService,
  ) {}

  // Catch up on overdue rentals when the server was down at midnight.
  async onApplicationBootstrap() {
    await this.markOverdueRentals();
  }

  // ACTIVE rentals whose end date has passed become OVERDUE.
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, {
    name: 'mark-overdue-rentals',
    waitForCompletion: true,
  })
  async markOverdueRentals() {
    try {
      const count = await this.rentals.markOverdue();

      if (count > 0) {
        this.logger.log(`Marked ${count} rentals as overdue`);
      }
    } catch (error) {
      this.logger.error(
        'Failed to mark overdue rentals',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  // إنهاء الحجوزات والـ Checkouts المنتهية
  @Cron(CronExpression.EVERY_5_MINUTES, {
    name: 'expire-checkouts',
    waitForCompletion: true,
  })
  async expireCheckouts() {
    const now = new Date();

    const expiredCheckouts = await this.prisma.checkout.findMany({
      where: {
        status: CheckoutStatus.PENDING,
        expiresAt: { lte: now },
      },
      select: { id: true },
    });

    for (const checkout of expiredCheckouts) {
      try {
        await this.prisma.$transaction(
          async (tx) => {
            const result = await tx.checkout.updateMany({
              where: {
                id: checkout.id,
                status: CheckoutStatus.PENDING,
                expiresAt: { lte: now },
              },
              data: {
                status: CheckoutStatus.EXPIRED,
              },
            });

            // ربما تم تأكيد الدفع قبل تنفيذ هذه المهمة
            if (result.count === 0) return;

            await tx.inventoryHold.updateMany({
              where: {
                checkoutId: checkout.id,
                status: InventoryHoldStatus.ACTIVE,
              },
              data: {
                status: InventoryHoldStatus.EXPIRED,
              },
            });

            await tx.purchase.updateMany({
              where: {
                checkoutId: checkout.id,
                status: OrderStatus.PENDING,
              },
              data: {
                status: OrderStatus.CANCELLED,
              },
            });

            await tx.rental.updateMany({
              where: {
                checkoutId: checkout.id,
                status: RentalStatus.PENDING,
              },
              data: {
                status: RentalStatus.CANCELLED,
              },
            });

            await tx.subscription.updateMany({
              where: {
                checkoutId: checkout.id,
                status: SubscriptionStatus.PENDING,
              },
              data: {
                status: SubscriptionStatus.CANCELLED,
              },
            });
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          },
        );

        this.logger.log(`Checkout ${checkout.id} expiration processed`);
      } catch (error) {
        this.logger.error(
          `Failed to expire checkout ${checkout.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  // تفريغ السلال التي لم يحدث عليها نشاط منذ ساعة
  @Cron(CronExpression.EVERY_5_MINUTES, {
    name: 'cleanup-abandoned-carts',
    waitForCompletion: true,
  })
  async cleanupAbandonedCarts() {
    const cutoff = new Date(Date.now() - 60 * 60 * 1000);

    const abandonedCarts = await this.prisma.cart.findMany({
      where: {
        lastActivityAt: { lte: cutoff },
      },
      select: {
        id: true,
      },
    });

    if (abandonedCarts.length === 0) return;

    const result = await this.prisma.cartItem.deleteMany({
      where: {
        cartId: {
          in: abandonedCarts.map((cart) => cart.id),
        },
      },
    });

    this.logger.log(
      `Removed ${result.count} items from abandoned carts`,
    );
  }
}