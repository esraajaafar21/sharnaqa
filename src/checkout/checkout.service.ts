
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  CartItemType,
  CheckoutStatus,
  ClothingStatus,
  InventoryHoldStatus,
  OrderStatus,
  PaymentStatus,
  ReferenceType,
  RentalStatus,
  Role,
  ShipmentStatus,
  SubscriptionStatus,
  SubscriptionMonthlyPaymentStatus,
  WalletTransactionType,
} from '../generated/prisma/enums.js';

import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prismaService.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import type { CheckoutDto } from './dto/checkout.dto.js';
import {
  deliveryDetails,
  isPurchaseDeliveryComplete,
} from './checkout-delivery.js';
import { cartItemsToRestore } from './checkout-cancel.js';
import type { PaginationDto } from '../common/dto/pagination.dto.js';
import { paginationMeta } from '../common/utils/pagination.js';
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
  CHILD_SUBSCRIPTION_IN_CART,
  findRepeatedChild,
} from '../subscriptions/subscription-rules.js';

const CHECKOUT_DURATION_MS = 60 * 60 * 1000;

// Same includes as the checkout create response.
const CHECKOUT_DETAIL_INCLUDE = {
  purchases: {
    include: {
      clothingItem: {
        include: {
          images: true,
        },
      },
    },
  },
  rentals: {
    include: {
      clothingItem: {
        include: {
          images: true,
        },
      },
    },
  },
  subscriptions: {
    include: {
      child: true,
      plan: true,
    },
  },
  payment: true,
  inventoryHolds: true,
  deliveryArea: true,
  shipment: true,
} satisfies Prisma.CheckoutInclude;

const ALLOWED_SUBSCRIPTION_DURATIONS = [6, 12, 24];

@Injectable()
export class CheckoutService {
  constructor(private readonly prisma: PrismaService) {}

  private toDay(value: Date): Date {
    return new Date(
      Date.UTC(
        value.getUTCFullYear(),
        value.getUTCMonth(),
        value.getUTCDate(),
      ),
    );
  }

  private today(): Date {
    return this.toDay(new Date());
  }

  private getRentalDays(
    startDate: Date,
    endDate: Date,
  ): number {
    return countRentalDays(startDate, endDate);
  }

  // Owner: one checkout with the same includes as the create response.
  async getCheckout(
    user: AuthenticatedUser,
    checkoutId: number,
  ) {
    const checkout = await this.prisma.checkout.findFirst({
      where: {
        id: checkoutId,
        userId: user.userId,
      },
      include: CHECKOUT_DETAIL_INCLUDE,
    });

    if (!checkout) {
      throw new NotFoundException('Checkout not found');
    }

    return checkout;
  }

  // Owner: checkout summaries, newest first.
  async listMine(
    user: AuthenticatedUser,
    query: PaginationDto,
  ) {
    const { page, limit } = query;
    const where = { userId: user.userId };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.checkout.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          total: true,
          shippingFee: true,
          status: true,
          expiresAt: true,
          createdAt: true,
          governorate: true,
          area: true,
          payment: {
            select: {
              id: true,
              status: true,
              paidAt: true,
            },
          },
          shipment: {
            select: {
              id: true,
              status: true,
            },
          },
          _count: {
            select: {
              purchases: true,
              rentals: true,
              subscriptions: true,
            },
          },
        },
      }),
      this.prisma.checkout.count({ where }),
    ]);

    return {
      data,
      meta: paginationMeta(total, page, limit),
    };
  }

  private addMonths(date: Date, months: number): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();

    const targetMonth = month + months;

    const lastDay = new Date(
      Date.UTC(year, targetMonth + 1, 0),
    ).getUTCDate();

    return new Date(
      Date.UTC(
        year,
        targetMonth,
        Math.min(day, lastDay),
      ),
    );
  }

  private validateSubscriptionDuration(
    durationMonths: number,
  ): void {
    if (
      !ALLOWED_SUBSCRIPTION_DURATIONS.includes(
        durationMonths,
      )
    ) {
      throw new BadRequestException(
        'Subscription duration must be 6, 12 or 24 months',
      );
    }
  }

  async checkout(
    user: AuthenticatedUser,
    dto: CheckoutDto,
  ) {
    if (user.role !== Role.PARENT) {
      throw new ForbiddenException(
        'Only parents can checkout',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const now = new Date();

          // 1. Expire this user's old pending checkouts.
          const expiredCheckouts =
            await tx.checkout.findMany({
              where: {
                userId: user.userId,
                status: CheckoutStatus.PENDING,
                expiresAt: {
                  lte: now,
                },
              },
              select: {
                id: true,
              },
            });

          const expiredIds = expiredCheckouts.map(
            (checkout) => checkout.id,
          );

          if (expiredIds.length > 0) {
            await tx.checkout.updateMany({
              where: {
                id: { in: expiredIds },
                status: CheckoutStatus.PENDING,
              },
              data: {
                status: CheckoutStatus.EXPIRED,
              },
            });

            await tx.inventoryHold.updateMany({
              where: {
                checkoutId: { in: expiredIds },
                status: InventoryHoldStatus.ACTIVE,
              },
              data: {
                status: InventoryHoldStatus.EXPIRED,
              },
            });

            await tx.purchase.updateMany({
              where: {
                checkoutId: { in: expiredIds },
                status: OrderStatus.PENDING,
              },
              data: {
                status: OrderStatus.CANCELLED,
              },
            });

            await tx.rental.updateMany({
              where: {
                checkoutId: { in: expiredIds },
                status: RentalStatus.PENDING,
              },
              data: {
                status: RentalStatus.CANCELLED,
              },
            });

            await tx.subscription.updateMany({
              where: {
                checkoutId: { in: expiredIds },
                status: SubscriptionStatus.PENDING,
              },
              data: {
                status: SubscriptionStatus.CANCELLED,
              },
            });
          }

          // 2. Release all expired active inventory holds.
          await tx.inventoryHold.updateMany({
            where: {
              status: InventoryHoldStatus.ACTIVE,
              expiresAt: {
                lte: now,
              },
            },
            data: {
              status: InventoryHoldStatus.EXPIRED,
            },
          });

          // 3. Do not allow another valid pending checkout.
          const existingCheckout =
            await tx.checkout.findFirst({
              where: {
                userId: user.userId,
                status: CheckoutStatus.PENDING,
                expiresAt: {
                  gt: now,
                },
              },
              select: {
                id: true,
              },
            });

          if (existingCheckout) {
            throw new ConflictException(
              'You already have a pending checkout',
            );
          }

          // 4. Load the cart.
          const cart = await tx.cart.findUnique({
            where: {
              userId: user.userId,
            },
            include: {
              items: {
                orderBy: {
                  createdAt: 'asc',
                },
              },
            },
          });

          if (!cart || cart.items.length === 0) {
            throw new BadRequestException(
              'Your cart is empty',
            );
          }

          let total = new Prisma.Decimal(0);

          const purchaseItems: Array<{
            clothingItemId: number;
            price: Prisma.Decimal;
          }> = [];

          const rentalItems: Array<{
            clothingItemId: number;
            startDate: Date;
            endDate: Date;
            price: Prisma.Decimal;
          }> = [];

          const subscriptionItems: Array<{
            planId: number;
            childId: number;
            price: Prisma.Decimal;
            durationMonths: number;
          }> = [];

          const clothingTypes = new Map<
            number,
            CartItemType
          >();

          // 5. Validate cart items and calculate total.
          for (const cartItem of cart.items) {
            if (cartItem.quantity !== 1) {
              throw new BadRequestException(
                'Invalid cart item quantity',
              );
            }

            if (
              cartItem.type === CartItemType.PURCHASE ||
              cartItem.type === CartItemType.RENTAL
            ) {
              if (!cartItem.clothingItemId) {
                throw new BadRequestException(
                  'Clothing item ID is missing',
                );
              }

              const clothingItem =
                await tx.clothingItem.findUnique({
                  where: {
                    id: cartItem.clothingItemId,
                  },
                });

              if (!clothingItem) {
                throw new NotFoundException(
                  'Clothing item not found',
                );
              }

              // One clothing item can appear only once per checkout.
              if (clothingTypes.has(clothingItem.id)) {
                throw new BadRequestException(
                  'This clothing item already exists in your cart',
                );
              }

              clothingTypes.set(
                clothingItem.id,
                cartItem.type,
              );

              if (
                await hasActiveHold(tx, clothingItem.id, now)
              ) {
                throw new ConflictException(
                  'This clothing item is already reserved',
                );
              }

              // Purchase.
              if (
                cartItem.type === CartItemType.PURCHASE
              ) {
                if (
                  clothingItem.status !==
                  ClothingStatus.AVAILABLE
                ) {
                  throw new ConflictException(
                    `Clothing item ${clothingItem.id} is no longer available`,
                  );
                }

                if (clothingItem.salePrice.lessThanOrEqualTo(0)) {
                  throw new BadRequestException(
                    `Clothing item ${clothingItem.id} is not for sale`,
                  );
                }

                if (
                  await hasOpenRental(
                    tx,
                    clothingItem.id,
                    this.today(),
                  )
                ) {
                  throw new ConflictException(
                    `Clothing item ${clothingItem.id} is booked for rental`,
                  );
                }

                const price = clothingItem.salePrice;

                purchaseItems.push({
                  clothingItemId: clothingItem.id,
                  price,
                });

                total = total.plus(price);
              }

              // Rental.
              if (
                cartItem.type === CartItemType.RENTAL
              ) {
                if (
                  clothingItem.status !==
                    ClothingStatus.AVAILABLE &&
                  clothingItem.status !==
                    ClothingStatus.RENTED
                ) {
                  throw new ConflictException(
                    `Clothing item ${clothingItem.id} is no longer available`,
                  );
                }

                if (clothingItem.rentPrice.lessThanOrEqualTo(0)) {
                  throw new BadRequestException(
                    `Clothing item ${clothingItem.id} is not available for rent`,
                  );
                }

                if (
                  !cartItem.startDate ||
                  !cartItem.endDate
                ) {
                  throw new BadRequestException(
                    'Rental dates are required',
                  );
                }

                const startDate = this.toDay(
                  cartItem.startDate,
                );

                const endDate = this.toDay(
                  cartItem.endDate,
                );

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
                  throw new ConflictException(
                    'This item is already reserved during these dates',
                  );
                }

                const price = clothingItem.rentPrice.mul(
                  this.getRentalDays(startDate, endDate),
                );

                rentalItems.push({
                  clothingItemId: clothingItem.id,
                  startDate,
                  endDate,
                  price,
                });

                total = total.plus(price);
              }            } else if (
              cartItem.type === CartItemType.SUBSCRIPTION
            ) {
              if (!cartItem.planId || !cartItem.childId) {
                throw new BadRequestException(
                  'Plan ID and child ID are required',
                );
              }

              const child = await tx.child.findFirst({
                where: {
                  id: cartItem.childId,
                  userId: user.userId,
                },
                select: {
                  id: true,
                },
              });

              if (!child) {
                throw new NotFoundException(
                  'Child not found or does not belong to you',
                );
              }

              const plan =
                await tx.subscriptionPlan.findFirst({
                  where: {
                    id: cartItem.planId,
                    isActive: true,
                  },
                });

              if (!plan) {
                throw new NotFoundException(
                  'Subscription plan not found or inactive',
                );
              }

              this.validateSubscriptionDuration(
                plan.durationMonths,
              );

              // One subscription per child.
              if (
                subscriptionItems.some(
                  (item) => item.childId === child.id,
                )
              ) {
                throw new ConflictException(
                  CHILD_SUBSCRIPTION_IN_CART,
                );
              }

              await assertChildCanSubscribe(
                tx,
                child.id,
                now,
              );

              // First month only. Future months are paid manually.
              const price = plan.monthlyPrice;

              subscriptionItems.push({
                planId: plan.id,
                childId: child.id,
                price,
                durationMonths: plan.durationMonths,
              });

              total = total.plus(price);
            } else {
              throw new BadRequestException(
                'Invalid cart item type',
              );
            }
          }

          // 6. Delivery is required for purchases. For other carts
          // (a subscription's first box, for example) it is stored
          // when sent. Only purchases pay the shipping fee.
          const hasPurchases = purchaseItems.length > 0;
          const delivery = deliveryDetails(dto);

          let deliveryArea: {
            id: number;
            governorate: string;
            area: string;
            shippingFee: Prisma.Decimal;
          } | null = null;

          let shippingFee = new Prisma.Decimal(0);

          if (
            hasPurchases &&
            !isPurchaseDeliveryComplete(dto, delivery)
          ) {
            throw new BadRequestException(
              'Delivery area, recipient name, phone and detailed address are required for purchases',
            );
          }

          if (dto.deliveryAreaId !== undefined) {
            deliveryArea =
              await tx.deliveryArea.findFirst({
                where: {
                  id: dto.deliveryAreaId,
                  isActive: true,
                },
                select: {
                  id: true,
                  governorate: true,
                  area: true,
                  shippingFee: true,
                },
              });

            if (!deliveryArea) {
              throw new NotFoundException(
                'Delivery area not found or inactive',
              );
            }

            if (hasPurchases) {
              shippingFee = deliveryArea.shippingFee;
              total = total.plus(shippingFee);
            }
          }

          if (total.lessThanOrEqualTo(0)) {
            throw new BadRequestException(
              'Checkout total must be greater than zero',
            );
          }

          // 7. Create one pending checkout.
          const expiresAt = new Date(
            now.getTime() + CHECKOUT_DURATION_MS,
          );

          const checkout = await tx.checkout.create({
            data: {
              userId: user.userId,
              total,
              status: CheckoutStatus.PENDING,
              expiresAt,

              deliveryAreaId: deliveryArea?.id ?? null,
              governorate:
                deliveryArea?.governorate ?? null,
              area: deliveryArea?.area ?? null,

              ...delivery,

              shippingFee,
            },
          });

          // 8. Create temporary holds for purchases only.
          for (const item of purchaseItems) {
            await tx.inventoryHold.create({
              data: {
                checkoutId: checkout.id,
                clothingItemId: item.clothingItemId,
                status: InventoryHoldStatus.ACTIVE,
                expiresAt,
              },
            });

            await tx.purchase.create({
              data: {
                userId: user.userId,
                clothingItemId: item.clothingItemId,
                price: item.price,
                status: OrderStatus.PENDING,
                checkoutId: checkout.id,
              },
            });
          }

          // 9. Create pending rentals.
          for (const item of rentalItems) {
            await tx.rental.create({
              data: {
                userId: user.userId,
                clothingItemId: item.clothingItemId,
                startDate: item.startDate,
                endDate: item.endDate,
                price: item.price,
                status: RentalStatus.PENDING,
                checkoutId: checkout.id,
              },
            });
          }

          // 10. Create pending subscriptions with full duration.
          const subscriptionStartDate = this.today();

          for (const item of subscriptionItems) {
            const subscriptionEndDate = this.addMonths(
              subscriptionStartDate,
              item.durationMonths,
            );

            await tx.subscription.create({
              data: {
                userId: user.userId,
                childId: item.childId,
                planId: item.planId,
                status: SubscriptionStatus.PENDING,
                startDate: subscriptionStartDate,
                endDate: subscriptionEndDate,
                checkoutId: checkout.id,
              },
            });
          }

          // 11. Create one pending payment for the checkout.
          await tx.payment.create({
            data: {
              userId: user.userId,
              amount: total,
              type: 'WALLET',
              status: PaymentStatus.PENDING,
              refType: ReferenceType.CHECKOUT,
              refId: checkout.id,
              checkoutId: checkout.id,
              paidAt: null,
            },
          });

          // No wallet debit here.
          // No wallet transaction here.
          // No clothing item is marked SOLD here.
          // No shipment is created before payment.

          // 12. Empty the cart in the same transaction.
          await tx.cartItem.deleteMany({
            where: {
              cartId: cart.id,
            },
          });

          await tx.cart.update({
            where: {
              id: cart.id,
            },
            data: {
              lastActivityAt: now,
            },
          });

          // 13. Return the pending checkout.
          return tx.checkout.findUnique({
            where: {
              id: checkout.id,
            },
            include: CHECKOUT_DETAIL_INCLUDE,
          });
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Checkout conflict. Please try again',
        );
      }

      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A checkout or inventory reservation already exists',
        );
      }

      throw error;
    }
  }

  // Owner: cancel a PENDING checkout so a new one can start at once.
  // Nothing was paid, so nothing is refunded. Its lines go back to the
  // cart, because checkout creation emptied the cart.
  async cancelCheckout(
    user: AuthenticatedUser,
    checkoutId: number,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const now = new Date();

          const checkout = await tx.checkout.findFirst({
            where: {
              id: checkoutId,
              userId: user.userId,
            },
            select: {
              status: true,
              purchases: {
                where: { status: OrderStatus.PENDING },
                select: { clothingItemId: true },
              },
              rentals: {
                where: { status: RentalStatus.PENDING },
                select: {
                  clothingItemId: true,
                  startDate: true,
                  endDate: true,
                },
              },
              subscriptions: {
                where: { status: SubscriptionStatus.PENDING },
                select: { planId: true, childId: true },
              },
            },
          });

          if (!checkout) {
            throw new NotFoundException('Checkout not found');
          }

          if (checkout.status !== CheckoutStatus.PENDING) {
            throw new ConflictException(
              'Checkout is not pending',
            );
          }

          const checkoutUpdate = await tx.checkout.updateMany({
            where: {
              id: checkoutId,
              userId: user.userId,
              status: CheckoutStatus.PENDING,
            },
            data: {
              status: CheckoutStatus.CANCELLED,
            },
          });

          if (checkoutUpdate.count !== 1) {
            throw new ConflictException(
              'Checkout has already been processed',
            );
          }

          await tx.inventoryHold.updateMany({
            where: {
              checkoutId,
              status: InventoryHoldStatus.ACTIVE,
            },
            data: {
              status: InventoryHoldStatus.RELEASED,
            },
          });

          await tx.purchase.updateMany({
            where: {
              checkoutId,
              status: OrderStatus.PENDING,
            },
            data: {
              status: OrderStatus.CANCELLED,
            },
          });

          await tx.rental.updateMany({
            where: {
              checkoutId,
              status: RentalStatus.PENDING,
            },
            data: {
              status: RentalStatus.CANCELLED,
            },
          });

          await tx.subscription.updateMany({
            where: {
              checkoutId,
              status: SubscriptionStatus.PENDING,
            },
            data: {
              status: SubscriptionStatus.CANCELLED,
            },
          });

          // Put the checkout lines back in the cart.
          const cart = await tx.cart.upsert({
            where: { userId: user.userId },
            create: { userId: user.userId, lastActivityAt: now },
            update: { lastActivityAt: now },
          });

          const existing = await tx.cartItem.findMany({
            where: { cartId: cart.id },
            select: {
              type: true,
              clothingItemId: true,
              childId: true,
            },
          });

          const restored = cartItemsToRestore(checkout, existing);

          if (restored.length > 0) {
            await tx.cartItem.createMany({
              data: restored.map((item) => ({
                cartId: cart.id,
                ...item,
              })),
            });
          }

          return tx.checkout.findUnique({
            where: {
              id: checkoutId,
            },
            include: CHECKOUT_DETAIL_INCLUDE,
          });
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Checkout conflict. Please try again',
        );
      }

      throw error;
    }
  }

  async confirmCheckout(
    user: AuthenticatedUser,
    checkoutId: number,
  ) {
    if (user.role !== Role.PARENT) {
      throw new ForbiddenException(
        'Only parents can confirm checkout',
      );
    }

    const result = await this.prisma.$transaction(
      async (tx) => {
        const now = new Date();

        // 1. Find checkout belonging to this user.
        const checkout = await tx.checkout.findFirst({
          where: {
            id: checkoutId,
            userId: user.userId,
          },
          include: {
            purchases: true,
            rentals: true,
            subscriptions: {
              include: {
                plan: true,
              },
            },
            payment: true,
            inventoryHolds: true,
          },
        });

        if (!checkout) {
          throw new NotFoundException(
            'Checkout not found',
          );
        }

        // 2. Prevent duplicate payment.
        if (checkout.status === CheckoutStatus.PAID) {
          return {
            alreadyPaid: true,
            checkout,
          };
        }

        if (checkout.status !== CheckoutStatus.PENDING) {
          throw new ConflictException(
            'Checkout is not pending',
          );
        }

        // 3. Expire checkout if its deadline passed.
        if (checkout.expiresAt <= now) {
          await tx.checkout.updateMany({
            where: {
              id: checkoutId,
              status: CheckoutStatus.PENDING,
            },
            data: {
              status: CheckoutStatus.EXPIRED,
            },
          });

          await tx.inventoryHold.updateMany({
            where: {
              checkoutId,
              status: InventoryHoldStatus.ACTIVE,
            },
            data: {
              status: InventoryHoldStatus.EXPIRED,
            },
          });

          await tx.purchase.updateMany({
            where: {
              checkoutId,
              status: OrderStatus.PENDING,
            },
            data: {
              status: OrderStatus.CANCELLED,
            },
          });

          await tx.rental.updateMany({
            where: {
              checkoutId,
              status: RentalStatus.PENDING,
            },
            data: {
              status: RentalStatus.CANCELLED,
            },
          });

          await tx.subscription.updateMany({
            where: {
              checkoutId,
              status: SubscriptionStatus.PENDING,
            },
            data: {
              status: SubscriptionStatus.CANCELLED,
            },
          });

          return {
            expired: true,
          };
        }

        // 4. Verify pending payment.
        if (
          !checkout.payment ||
          checkout.payment.status !== PaymentStatus.PENDING
        ) {
          throw new ConflictException(
            'Pending payment not found',
          );
        }

        // 5. Verify all purchase holds are still valid.
        const activeHolds =
          await tx.inventoryHold.count({
            where: {
              checkoutId,
              status: InventoryHoldStatus.ACTIVE,
              expiresAt: {
                gt: now,
              },
            },
          });

        if (activeHolds !== checkout.purchases.length) {
          throw new ConflictException(
            'One or more inventory reservations are no longer valid',
          );
        }

        // 6. Verify and claim purchased clothing items.
        for (const purchase of checkout.purchases) {
          const hold = checkout.inventoryHolds.find(
            (item) =>
              item.clothingItemId === purchase.clothingItemId &&
              item.status === InventoryHoldStatus.ACTIVE &&
              item.expiresAt > now,
          );

          if (!hold) {
            throw new ConflictException(
              'A purchase reservation has expired',
            );
          }

          const claimed = await tx.clothingItem.updateMany({
            where: {
              id: purchase.clothingItemId,
              status: ClothingStatus.AVAILABLE,
            },
            data: {
              status: ClothingStatus.SOLD,
            },
          });

          if (claimed.count !== 1) {
            throw new ConflictException(
              'A clothing item is no longer available',
            );
          }
        }

        // 7. Debit wallet exactly once.
        const debit = await tx.user.updateMany({
          where: {
            id: user.userId,
            walletBalance: {
              gte: checkout.total,
            },
          },
          data: {
            walletBalance: {
              decrement: checkout.total,
            },
          },
        });

        if (debit.count !== 1) {
          // The frontend matches on this exact text.
          throw new BadRequestException(
            'Insufficient wallet balance',
          );
        }

        // 8. Mark payment as paid.
        const paymentUpdate =
          await tx.payment.updateMany({
            where: {
              id: checkout.payment.id,
              userId: user.userId,
              status: PaymentStatus.PENDING,
            },
            data: {
              status: PaymentStatus.PAID,
              paidAt: now,
            },
          });

        if (paymentUpdate.count !== 1) {
          throw new ConflictException(
            'Payment has already been processed',
          );
        }

        // 9. Mark purchases as paid.
        const purchaseUpdate =
          await tx.purchase.updateMany({
            where: {
              checkoutId,
              status: OrderStatus.PENDING,
            },
            data: {
              status: OrderStatus.PAID,
            },
          });

        if (
          purchaseUpdate.count !==
          checkout.purchases.length
        ) {
          throw new ConflictException(
            'Some purchases could not be confirmed',
          );
        }

        // 10. Rentals stay PENDING (booked) until an admin activates
        // them at pickup. The item is marked RENTED now only when the
        // rental has already started; future dates are blocked through
        // the rental rows themselves.
        const pendingRentals = await tx.rental.count({
          where: {
            checkoutId,
            status: RentalStatus.PENDING,
          },
        });

        if (pendingRentals !== checkout.rentals.length) {
          throw new ConflictException(
            'Some rentals are no longer pending',
          );
        }

        const confirmDay = this.today();

        for (const rental of checkout.rentals) {
          if (this.toDay(rental.startDate) > confirmDay) {
            continue;
          }

          const itemUpdate =
            await tx.clothingItem.updateMany({
              where: {
                id: rental.clothingItemId,
                status: ClothingStatus.AVAILABLE,
              },
              data: {
                status: ClothingStatus.RENTED,
              },
            });

          if (itemUpdate.count !== 1) {
            throw new ConflictException(
              'A rental item is no longer available',
            );
          }
        }

        // 11. Activate subscriptions and create monthly payments.
        // A child may hold only one open subscription.
        if (
          findRepeatedChild(
            checkout.subscriptions.map((item) => item.childId),
          ) !== null
        ) {
          throw new ConflictException(
            'This checkout has more than one subscription for the same child',
          );
        }

        for (const subscription of checkout.subscriptions) {
          await assertChildCanSubscribe(
            tx,
            subscription.childId,
            now,
            checkoutId,
          );
        }

        const subscriptionStartDate = this.today();

        for (const subscription of checkout.subscriptions) {
          const durationMonths =
            subscription.plan.durationMonths;

          this.validateSubscriptionDuration(
            durationMonths,
          );

          const subscriptionEndDate = this.addMonths(
            subscriptionStartDate,
            durationMonths,
          );

          const subscriptionUpdate =
            await tx.subscription.updateMany({
              where: {
                id: subscription.id,
                userId: user.userId,
                status: SubscriptionStatus.PENDING,
              },
              data: {
                status: SubscriptionStatus.ACTIVE,
                startDate: subscriptionStartDate,
                endDate: subscriptionEndDate,
              },
            });

          if (subscriptionUpdate.count !== 1) {
            throw new ConflictException(
              'A subscription could not be activated',
            );
          }

          // Create one payment record for every subscription month.
          // The first month is paid through this checkout.
          // Future months remain pending for manual wallet payment.
          const monthlyPayments = Array.from(
            { length: durationMonths },
            (_, index) => {
              const cycleNumber = index + 1;

              return {
                subscriptionId: subscription.id,
                cycleNumber,
                amount: subscription.plan.monthlyPrice,
                dueAt: this.addMonths(
                  subscriptionStartDate,
                  index,
                ),
                status:
                  cycleNumber === 1
                    ? SubscriptionMonthlyPaymentStatus.PAID
                    : SubscriptionMonthlyPaymentStatus.PENDING,
                paidAt: cycleNumber === 1 ? now : null,
              };
            },
          );

          await tx.subscriptionMonthlyPayment.createMany({
            data: monthlyPayments,
          });
        }

        // 12. Consume inventory holds.
        const holdsUpdate =
          await tx.inventoryHold.updateMany({
            where: {
              checkoutId,
              status: InventoryHoldStatus.ACTIVE,
            },
            data: {
              status: InventoryHoldStatus.CONSUMED,
            },
          });

        if (
          holdsUpdate.count !== checkout.purchases.length
        ) {
          throw new ConflictException(
            'Some inventory reservations could not be consumed',
          );
        }

        // 13. Mark checkout as paid.
        const checkoutUpdate =
          await tx.checkout.updateMany({
            where: {
              id: checkoutId,
              userId: user.userId,
              status: CheckoutStatus.PENDING,
            },
            data: {
              status: CheckoutStatus.PAID,
            },
          });

        if (checkoutUpdate.count !== 1) {
          throw new ConflictException(
            'Checkout has already been processed',
          );
        }

        // 14. Create one shipment for all purchases.
        if (checkout.purchases.length > 0) {
          await tx.shipment.create({
            data: {
              checkoutId,
              status: ShipmentStatus.PENDING,
            },
          });
        }

        // 15. Create exactly one wallet debit transaction for checkout.
        await tx.walletTransaction.create({
          data: {
            userId: user.userId,
            amount: checkout.total,
            type: WalletTransactionType.DEBIT,
            refType: ReferenceType.CHECKOUT,
            refId: checkoutId,
            checkoutId,
          },
        });

        // 16. Return updated checkout.
        return {
          alreadyPaid: false,
          checkout: await tx.checkout.findUnique({
            where: {
              id: checkoutId,
            },
            include: {
              purchases: true,
              rentals: true,
              subscriptions: {
                include: {
                  plan: true,
                  monthlyPayments: {
                    orderBy: {
                      cycleNumber: 'asc',
                    },
                  },
                },
              },
              payment: true,
              walletTransaction: true,
              inventoryHolds: true,
              deliveryArea: true,
              shipment: true,
            },
          }),
        };
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    if ('expired' in result && result.expired) {
      throw new ConflictException(
        'Checkout has expired. Please create a new checkout',
      );
    }

    return result;
  }
}
