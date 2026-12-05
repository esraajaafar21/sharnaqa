
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  CartItemType,
  ClothingStatus,
  OrderStatus,
  PaymentStatus,
  ReferenceType,
  RentalStatus,
  Role,
  SubscriptionStatus,
  WalletTransactionType,
} from '../generated/prisma/enums.js';

import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prismaService.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

const MAX_RENTAL_DAYS = 14;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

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
    return (
      Math.floor(
        (endDate.getTime() - startDate.getTime()) /
          DAY_IN_MS,
      ) + 1
    );
  }

  private addOneMonth(date: Date): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();

    const targetMonth = month + 1;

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

  async checkout(user: AuthenticatedUser) {
    if (user.role !== Role.PARENT) {
      throw new ForbiddenException(
        'Only parents can checkout',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Load the user's cart.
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

          const cartItems = cart.items;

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
          }> = [];

          // Prevent duplicate purchases and mixing purchase/rental
          // for the same clothing item.
          const clothingTypes = new Map<number, CartItemType>();

          // 2. Validate every cart item and calculate prices.
          for (const cartItem of cartItems) {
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

              if (
                clothingItem.status !==
                ClothingStatus.AVAILABLE
              ) {
                throw new ConflictException(
                  `Clothing item ${clothingItem.id} is no longer available`,
                );
              }

              const previousType = clothingTypes.get(
                clothingItem.id,
              );

              if (
                previousType !== undefined &&
                previousType !== cartItem.type
              ) {
                throw new BadRequestException(
                  'The same clothing item cannot be purchased and rented in one checkout',
                );
              }

              if (
                previousType === CartItemType.PURCHASE &&
                cartItem.type === CartItemType.PURCHASE
              ) {
                throw new BadRequestException(
                  'This clothing item already exists in your cart',
                );
              }

              clothingTypes.set(
                clothingItem.id,
                cartItem.type,
              );

              // Purchase.
              if (
                cartItem.type === CartItemType.PURCHASE
              ) {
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

                // Recheck existing reservations.
                const existingRental =
                  await tx.rental.findFirst({
                    where: {
                      clothingItemId: clothingItem.id,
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
                    select: {
                      id: true,
                    },
                  });

                if (existingRental) {
                  throw new ConflictException(
                    'This item is already reserved during these dates',
                  );
                }

                // Check overlapping rental periods inside this cart.
                const overlappingCartRental =
                  rentalItems.some(
                    (item) =>
                      item.clothingItemId === clothingItem.id &&
                      item.startDate <= endDate &&
                      item.endDate >= startDate,
                  );

                if (overlappingCartRental) {
                  throw new BadRequestException(
                    'Overlapping rental periods exist in your cart',
                  );
                }

                const price =
                  clothingItem.rentPrice.mul(rentalDays);

                rentalItems.push({
                  clothingItemId: clothingItem.id,
                  startDate,
                  endDate,
                  price,
                });

                total = total.plus(price);
              }
            } else if (
              cartItem.type === CartItemType.SUBSCRIPTION
            ) {
              // Subscription.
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

              const price = plan.monthlyPrice;

              subscriptionItems.push({
                planId: plan.id,
                childId: child.id,
                price,
              });

              total = total.plus(price);
            } else {
              throw new BadRequestException(
                'Invalid cart item type',
              );
            }
          }

          if (total.lessThanOrEqualTo(0)) {
            throw new BadRequestException(
              'Checkout total must be greater than zero',
            );
          }

          // 3. Create one Checkout record.
          const checkout = await tx.checkout.create({
            data: {
              userId: user.userId,
              total,
            },
          });

          // 4. Create purchases.
          for (const item of purchaseItems) {
            const claimed =
              await tx.clothingItem.updateMany({
                where: {
                  id: item.clothingItemId,
                  status: ClothingStatus.AVAILABLE,
                },
                data: {
                  status: ClothingStatus.SOLD,
                },
              });

            if (claimed.count !== 1) {
              throw new ConflictException(
                'A clothing item is no longer available for purchase',
              );
            }

            await tx.purchase.create({
              data: {
                userId: user.userId,
                clothingItemId: item.clothingItemId,
                price: item.price,
                status: OrderStatus.PAID,
                checkoutId: checkout.id,
              },
            });
          }

          // 5. Create rentals.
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

          // 6. Create subscriptions.
          const startDate = this.today();
          const endDate = this.addOneMonth(startDate);

          for (const item of subscriptionItems) {
            await tx.subscription.create({
              data: {
                userId: user.userId,
                childId: item.childId,
                planId: item.planId,
                status: SubscriptionStatus.ACTIVE,
                startDate,
                endDate,
                checkoutId: checkout.id,
              },
            });
          }

          // 7. Debit the wallet exactly once.
          const debit = await tx.user.updateMany({
            where: {
              id: user.userId,
              walletBalance: {
                gte: total,
              },
            },
            data: {
              walletBalance: {
                decrement: total,
              },
            },
          });

          if (debit.count !== 1) {
            throw new ConflictException(
              'Insufficient wallet balance',
            );
          }

          // 8. Create one Payment for the whole checkout.
          await tx.payment.create({
            data: {
              userId: user.userId,
              amount: total,
              type: 'WALLET',
              status: PaymentStatus.PAID,
              refType: ReferenceType.CHECKOUT,
              refId: checkout.id,
              checkoutId: checkout.id,
              paidAt: new Date(),
            },
          });

          // 9. Create one WalletTransaction.
          await tx.walletTransaction.create({
            data: {
              userId: user.userId,
              amount: total,
              type: WalletTransactionType.DEBIT,
              refType: ReferenceType.CHECKOUT,
              refId: checkout.id,
              checkoutId: checkout.id,
            },
          });

          // 10. Empty the cart only after all operations succeed.
          await tx.cartItem.deleteMany({
            where: {
              cartId: cart.id,
            },
          });

          // Return the completed checkout with its records.
          return tx.checkout.findUnique({
            where: {
              id: checkout.id,
            },
            include: {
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
              walletTransaction: true,
            },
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
}
