
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';

import {
  CartItemType,
  ClothingStatus,
  RentalStatus,
} from '../generated/prisma/enums.js';

import { AddCartItemDto } from './dto/add-cart-item.dto.js';

const MAX_RENTAL_DAYS = 14;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private toDay(value: string | Date): Date {
    const dateString =
      value instanceof Date
        ? value.toISOString().slice(0, 10)
        : value.slice(0, 10);

    return new Date(`${dateString}T00:00:00.000Z`);
  }

  private today(): Date {
    const now = new Date();

    return new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
      ),
    );
  }

  private getRentalDays(
    startDate: Date,
    endDate: Date,
  ): number {
    return (
      Math.floor(
        (endDate.getTime() - startDate.getTime()) /
          DAY_IN_MS,
      ) + 1
    );
  }

  private async getOrCreateCart(userId: number) {
    return this.prisma.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async addToCart(
    userId: number,
    dto: AddCartItemDto,
  ) {
    const cart = await this.getOrCreateCart(userId);

    await this.prisma.$transaction(async (tx) => {
      if (
        dto.type === CartItemType.PURCHASE ||
        dto.type === CartItemType.RENTAL
      ) {
        if (!dto.clothingItemId) {
          throw new BadRequestException(
            'Clothing item ID is required',
          );
        }

        const clothingItem =
          await tx.clothingItem.findUnique({
            where: {
              id: dto.clothingItemId,
            },
          });

        if (!clothingItem) {
          throw new NotFoundException(
            'Clothing item not found',
          );
        }

        if (
          clothingItem.status !== ClothingStatus.AVAILABLE
        ) {
          throw new BadRequestException(
            'This clothing item is not available',
          );
        }

        // Purchase.
        if (dto.type === CartItemType.PURCHASE) {
          const existingItem =
            await tx.cartItem.findFirst({
              where: {
                cartId: cart.id,
                clothingItemId: dto.clothingItemId,
                type: CartItemType.PURCHASE,
              },
            });

          if (existingItem) {
            throw new BadRequestException(
              'This item is already in your cart',
            );
          }

          const existingRental =
            await tx.cartItem.findFirst({
              where: {
                cartId: cart.id,
                clothingItemId: dto.clothingItemId,
                type: CartItemType.RENTAL,
              },
            });

          if (existingRental) {
            throw new BadRequestException(
              'This item is already added for rental',
            );
          }

          await tx.cartItem.create({
            data: {
              cartId: cart.id,
              type: CartItemType.PURCHASE,
              clothingItemId: dto.clothingItemId,
            },
          });
        }

        // Rental.
        if (dto.type === CartItemType.RENTAL) {
          if (!dto.startDate || !dto.endDate) {
            throw new BadRequestException(
              'Rental start date and end date are required',
            );
          }

          const startDate = this.toDay(dto.startDate);
          const endDate = this.toDay(dto.endDate);

          if (
            Number.isNaN(startDate.getTime()) ||
            Number.isNaN(endDate.getTime())
          ) {
            throw new BadRequestException(
              'Invalid rental dates',
            );
          }

          if (startDate < this.today()) {
            throw new BadRequestException(
              'Rental start date cannot be in the past',
            );
          }

          if (endDate < startDate) {
            throw new BadRequestException(
              'Rental end date must be after or equal to start date',
            );
          }

          const rentalDays = this.getRentalDays(
            startDate,
            endDate,
          );

          if (rentalDays > MAX_RENTAL_DAYS) {
            throw new BadRequestException(
              `Rental period cannot exceed ${MAX_RENTAL_DAYS} days`,
            );
          }

          const existingPurchase =
            await tx.cartItem.findFirst({
              where: {
                cartId: cart.id,
                clothingItemId: dto.clothingItemId,
                type: CartItemType.PURCHASE,
              },
            });

          if (existingPurchase) {
            throw new BadRequestException(
              'This item is already added for purchase',
            );
          }

          const existingRental =
            await tx.rental.findFirst({
              where: {
                clothingItemId: dto.clothingItemId,
                status: {
                  in: [
                    RentalStatus.PENDING,
                    RentalStatus.ACTIVE,
                  ],
                },
                startDate: {
                  lte: endDate,
                },
                endDate: {
                  gte: startDate,
                },
              },
            });

          if (existingRental) {
            throw new BadRequestException(
              'This item is already rented or reserved during these dates',
            );
          }

          const existingCartRental =
            await tx.cartItem.findFirst({
              where: {
                cartId: cart.id,
                type: CartItemType.RENTAL,
                clothingItemId: dto.clothingItemId,
                startDate: {
                  lte: endDate,
                },
                endDate: {
                  gte: startDate,
                },
              },
            });

          if (existingCartRental) {
            throw new BadRequestException(
              'This item already has a rental period in your cart',
            );
          }

          await tx.cartItem.create({
            data: {
              cartId: cart.id,
              type: CartItemType.RENTAL,
              clothingItemId: dto.clothingItemId,
              startDate,
              endDate,
            },
          });
        }
      } else if (
        dto.type === CartItemType.SUBSCRIPTION
      ) {
        if (!dto.planId || !dto.childId) {
          throw new BadRequestException(
            'Plan ID and child ID are required',
          );
        }

        const child = await tx.child.findFirst({
          where: {
            id: dto.childId,
            userId,
          },
        });

        if (!child) {
          throw new NotFoundException(
            'Child not found or does not belong to you',
          );
        }

        const plan =
          await tx.subscriptionPlan.findUnique({
            where: {
              id: dto.planId,
            },
          });

        if (!plan || !plan.isActive) {
          throw new NotFoundException(
            'Subscription plan not found or inactive',
          );
        }

        const existingItem =
          await tx.cartItem.findFirst({
            where: {
              cartId: cart.id,
              type: CartItemType.SUBSCRIPTION,
              planId: dto.planId,
              childId: dto.childId,
            },
          });

        if (existingItem) {
          throw new BadRequestException(
            'This subscription plan is already in your cart for this child',
          );
        }

        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            type: CartItemType.SUBSCRIPTION,
            planId: dto.planId,
            childId: dto.childId,
          },
        });
      } else {
        throw new BadRequestException(
          'Invalid cart item type',
        );
      }

      await tx.cart.update({
        where: {
          id: cart.id,
        },
        data: {
          lastActivityAt: new Date(),
        },
      });
    });

    return this.getCart(userId);
  }

  async getCart(userId: number) {
    const cart = await this.prisma.cart.findUnique({
      where: {
        userId,
      },
      include: {
        items: {
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            clothingItem: {
              include: {
                images: true,
              },
            },
            plan: true,
            child: true,
          },
        },
      },
    });

    if (!cart) {
      return {
        id: null,
        items: [],
        totalItems: 0,
        total: 0,
      };
    }

    const items = cart.items.map((item) => {
      let unitPrice = 0;
      let rentalDays: number | null = null;

      if (
        item.type === CartItemType.PURCHASE &&
        item.clothingItem
      ) {
        unitPrice = Number(
          item.clothingItem.salePrice,
        );
      }

      if (
        item.type === CartItemType.RENTAL &&
        item.clothingItem &&
        item.startDate &&
        item.endDate
      ) {
        rentalDays = this.getRentalDays(
          item.startDate,
          item.endDate,
        );

        unitPrice =
          Number(item.clothingItem.rentPrice) *
          rentalDays;
      }

      if (
        item.type === CartItemType.SUBSCRIPTION &&
        item.plan
      ) {
        unitPrice = Number(
          item.plan.monthlyPrice,
        );
      }

      return {
        ...item,
        rentalDays,
        unitPrice,
        totalPrice: unitPrice * item.quantity,
      };
    });

    const total = items.reduce(
      (sum, item) => sum + item.totalPrice,
      0,
    );

    return {
      id: cart.id,
      items,
      totalItems: items.length,
      total,
    };
  }

  async removeFromCart(
    userId: number,
    itemId: number,
  ) {
    const cart = await this.prisma.cart.findUnique({
      where: {
        userId,
      },
    });

    if (!cart) {
      throw new NotFoundException(
        'Cart not found',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.cartItem.deleteMany({
        where: {
          id: itemId,
          cartId: cart.id,
        },
      });

      if (result.count === 0) {
        throw new NotFoundException(
          'Cart item not found',
        );
      }

      await tx.cart.update({
        where: {
          id: cart.id,
        },
        data: {
          lastActivityAt: new Date(),
        },
      });
    });

    return this.getCart(userId);
  }
}
