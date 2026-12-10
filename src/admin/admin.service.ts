import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prismaService.js';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardStats() {
    const [
      totalParents,
      totalChildren,

      totalClothing,
      availableClothing,
      soldClothing,
      rentedClothing,
      cleaningClothing,
      damagedClothing,

      activeSubscriptions,
      totalPurchases,
      totalRentals,

      pendingTradeIns,

      preparingBoxes,
      shippedBoxes,
      deliveredBoxes,
      returnedBoxes,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { role: 'PARENT' },
      }),

      this.prisma.child.count(),

      this.prisma.clothingItem.count(),

      this.prisma.clothingItem.count({
        where: { status: 'AVAILABLE' },
      }),

      this.prisma.clothingItem.count({
        where: { status: 'SOLD' },
      }),

      this.prisma.clothingItem.count({
        where: { status: 'RENTED' },
      }),

      this.prisma.clothingItem.count({
        where: { status: 'CLEANING' },
      }),

      this.prisma.clothingItem.count({
        where: { status: 'DAMAGED' },
      }),

      this.prisma.subscription.count({
        where: { status: 'ACTIVE' },
      }),

      this.prisma.purchase.count(),

      this.prisma.rental.count(),

      this.prisma.tradeIn.count({
        where: { status: 'PENDING' },
      }),

      this.prisma.clothingBox.count({
        where: { status: 'PREPARING' },
      }),

      this.prisma.clothingBox.count({
        where: { status: 'SHIPPED' },
      }),

      this.prisma.clothingBox.count({
        where: { status: 'DELIVERED' },
      }),

      this.prisma.clothingBox.count({
        where: { status: 'RETURNED' },
      }),
    ]);
const financialStats = await this.getFinancialStats();
    return {
              ...financialStats,
      users: {
        totalParents,
        totalChildren,
      },

      clothing: {
        total: totalClothing,
        available: availableClothing,
        sold: soldClothing,
        rented: rentedClothing,
        cleaning: cleaningClothing,
        damaged: damagedClothing,
      },

      subscriptions: {
        active: activeSubscriptions,
      },

      purchases: {
        total: totalPurchases,
      },

      rentals: {
        total: totalRentals,
      },

      tradeIns: {
        pending: pendingTradeIns,
      },

      boxes: {
        preparing: preparingBoxes,
        shipped: shippedBoxes,
        delivered: deliveredBoxes,
        returned: returnedBoxes,
      },
    };
  }

  async getFinancialStats() {
    const now = new Date();

    // بداية فترة آخر 6 أشهر، مع الشهر الحالي.
    const startDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
    );

    const checkouts = await this.prisma.checkout.findMany({
      where: {
        createdAt: { gte: startDate },
        payment: {
          is: {
            status: 'PAID',
            refType: 'CHECKOUT',
          },
        },
      },
      select: {
        createdAt: true,
        total: true,
        payment: {
          select: { amount: true },
        },
        purchases: {
          select: { price: true },
        },
        rentals: {
          select: { price: true },
        },
        subscriptions: {
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const monthlyMap = new Map<string, {
      revenue: number;
      purchases: number;
      rentals: number;
      subscriptions: number;
    }>();

    // تجهيز الأشهر الستة حتى تظهر الأشهر التي لا تحتوي عمليات أيضاً.
    for (let i = 0; i < 6; i++) {
      const date = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1),
      );

      const key = `${date.getUTCFullYear()}-${String(
        date.getUTCMonth() + 1,
      ).padStart(2, '0')}`;

      monthlyMap.set(key, {
        revenue: 0,
        purchases: 0,
        rentals: 0,
        subscriptions: 0,
      });
    }

    for (const checkout of checkouts) {
      const key = `${checkout.createdAt.getUTCFullYear()}-${String(
        checkout.createdAt.getUTCMonth() + 1,
      ).padStart(2, '0')}`;

      const month = monthlyMap.get(key);
      if (!month || !checkout.payment) continue;

      month.revenue += Number(checkout.payment.amount);

      month.purchases += checkout.purchases.length;
      month.rentals += checkout.rentals.length;
      month.subscriptions += checkout.subscriptions.length;
    }

    const [
      totalRevenue,
      purchaseRevenue,
      rentalRevenue,
      shippingRevenue,
    ] = await Promise.all([
      this.prisma.payment.aggregate({
        where: {
          status: 'PAID',
          refType: 'CHECKOUT',
        },
        _sum: { amount: true },
      }),

      // Purchases paid through a checkout, including those shipped or
      // delivered since.
      this.prisma.purchase.aggregate({
        where: { checkout: { is: { status: 'PAID' } } },
        _sum: { price: true },
      }),

      // Only rentals whose checkout was paid.
      this.prisma.rental.aggregate({
        where: { checkout: { is: { status: 'PAID' } } },
        _sum: { price: true },
      }),

      this.prisma.checkout.aggregate({
        where: { status: 'PAID' },
        _sum: { shippingFee: true },
      }),
    ]);

    const revenue = Number(totalRevenue._sum.amount ?? 0);
    const purchases = Number(purchaseRevenue._sum.price ?? 0);
    const rentals = Number(rentalRevenue._sum.price ?? 0);
    const shipping = Number(shippingRevenue._sum.shippingFee ?? 0);

    return {
      financial: {
        totalRevenue: revenue,
        purchaseRevenue: purchases,
        rentalRevenue: rentals,
        subscriptionRevenue: revenue - purchases - rentals - shipping,
      },

      monthlyStats: Array.from(monthlyMap.entries()).map(
        ([month, stats]) => ({
          month,
          ...stats,
        }),
      ),
    };
  }

}