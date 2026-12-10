
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';

import {
  CartItemType,
  ClothingStatus,
} from '../generated/prisma/enums.js';

import {
  hasActiveHold,
  hasOpenRental,
  hasRentalConflict,
} from '../modules/rentals/rental-availability.js';
import {
  countRentalDays,
  validateRentalDates,
} from '../modules/rentals/rental-rules.js';
import {
  assertChildCanSubscribe,
  CHILD_OTHER_PLAN_IN_CART,
  CHILD_SUBSCRIPTION_IN_CART,
} from '../subscriptions/subscription-rules.js';

import { AddCartItemDto } from './dto/add-cart-item.dto.js';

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
    return countRentalDays(startDate, endDate);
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

        // One clothing item can be in the cart only once, whatever the type.
        const alreadyInCart = await tx.cartItem.findFirst({
          where: {
            cartId: cart.id,
            clothingItemId: dto.clothingItemId,
          },
          select: { id: true },
        });

        if (alreadyInCart) {
          throw new BadRequestException(
            'This item is already in your cart',
          );
        }

        const now = new Date();

        if (await hasActiveHold(tx, clothingItem.id, now)) {
          throw new BadRequestException(
            'This item is reserved by another checkout',
          );
        }

        // Purchase.
        if (dto.type === CartItemType.PURCHASE) {
          if (
            clothingItem.status !== ClothingStatus.AVAILABLE
          ) {
            throw new BadRequestException(
              'This clothing item is not available',
            );
          }

          if (clothingItem.salePrice.lessThanOrEqualTo(0)) {
            throw new BadRequestException(
              'This item is not for sale',
            );
          }

          if (await hasOpenRental(tx, clothingItem.id, this.today())) {
            throw new BadRequestException(
              'This item is booked for rental and cannot be bought',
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

        // Rental. A RENTED item can still be booked for later dates.
        if (dto.type === CartItemType.RENTAL) {
          if (
            clothingItem.status !== ClothingStatus.AVAILABLE &&
            clothingItem.status !== ClothingStatus.RENTED
          ) {
            throw new BadRequestException(
              'This clothing item is not available',
            );
          }

          if (clothingItem.rentPrice.lessThanOrEqualTo(0)) {
            throw new BadRequestException(
              'This item is not available for rent',
            );
          }

          if (!dto.startDate || !dto.endDate) {
            throw new BadRequestException(
              'Rental start date and end date are required',
            );
          }

          const startDate = this.toDay(dto.startDate);
          const endDate = this.toDay(dto.endDate);

          const dateError = validateRentalDates(
            startDate,
            endDate,
            this.today(),
          );

          if (dateError) {
            throw new BadRequestException(dateError);
          }

          if (
            await hasRentalConflict(
              tx,
              clothingItem.id,
              startDate,
              endDate,
              this.today(),
            )
          ) {
            throw new BadRequestException(
              'This item is already booked during these dates',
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

        // One subscription per child, whatever the plan.
        const existingItem =
          await tx.cartItem.findFirst({
            where: {
              cartId: cart.id,
              type: CartItemType.SUBSCRIPTION,
              childId: dto.childId,
            },
            select: { planId: true },
          });

        if (existingItem) {
          throw new ConflictException(
            existingItem.planId === dto.planId
              ? CHILD_SUBSCRIPTION_IN_CART
              : CHILD_OTHER_PLAN_IN_CART,
          );
        }

        await assertChildCanSubscribe(
          tx,
          dto.childId,
          new Date(),
        );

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
