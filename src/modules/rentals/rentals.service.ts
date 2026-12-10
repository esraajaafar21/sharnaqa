import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AdminCreateRentalDto,
  CreateRentalDto,
  RentalQueryDto,
} from './dto/rental.dto.js';
import { PrismaService } from '../../prisma/prismaService.js';
import { AuthenticatedUser } from '../../auth/jwt.strategy.js';
import {
  CheckoutStatus,
  CleaningStatus,
  ClothingStatus,
  Prisma,
  ReferenceType,
  RentalStatus,
  Role,
  WalletTransactionType,
} from '../../generated/prisma/client.js';
import { paginationMeta } from '../../common/utils/pagination.js';
import { sourcesFor } from '../../common/utils/transitions.js';
import { today } from '../../common/utils/dates.js';
import {
  countRentalDays,
  RENTAL_TRANSITIONS,
  toUtcDay,
  validateRentalDates,
} from './rental-rules.js';
import {
  hasActiveHold,
  hasRentalConflict,
} from './rental-availability.js';

const RENTAL_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  clothingItem: {
    select: {
      id: true,
      name: true,
      size: true,
      category: true,
      rentPrice: true,
      status: true,
      images: {
        select: {
          id: true,
          imageUrl: true,
        },
        orderBy: {
          id: 'asc',
        },
      },
    },
  },
} satisfies Prisma.RentalInclude;

// "2026-12-15" or a full ISO string -> UTC midnight of that day.
function parseDay(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

@Injectable()
export class RentalsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ==================== CREATE RENTAL (parent) ====================

  async create(
    _dto: CreateRentalDto,
    _user: AuthenticatedUser,
  ) {
    throw new BadRequestException(
      'Use the cart to book a rental',
    );
  }

  // ==================== CREATE RENTAL (admin, in store) ====================

  async createForCustomer(dto: AdminCreateRentalDto) {
    const startDate = parseDay(dto.startDate);
    const endDate = parseDay(dto.endDate);
    const day = today();

    const dateError = validateRentalDates(startDate, endDate, day);

    if (dateError) {
      throw new BadRequestException(dateError);
    }

    return this.prisma.$transaction(
      async (tx) => {
        const customer = await tx.user.findUnique({
          where: { id: dto.userId },
          select: { id: true, role: true },
        });

        if (!customer) {
          throw new NotFoundException('Customer not found');
        }

        if (customer.role !== Role.PARENT) {
          throw new BadRequestException(
            'Rentals can only be created for customers',
          );
        }

        const item = await tx.clothingItem.findUnique({
          where: { id: dto.clothingItemId },
          select: { id: true, status: true, rentPrice: true },
        });

        if (!item) {
          throw new NotFoundException('Clothing item not found');
        }

        if (
          item.status !== ClothingStatus.AVAILABLE &&
          item.status !== ClothingStatus.RENTED
        ) {
          throw new ConflictException(
            'This clothing item is not available',
          );
        }

        if (item.rentPrice.lessThanOrEqualTo(0)) {
          throw new BadRequestException(
            'This item is not available for rent',
          );
        }

        if (await hasActiveHold(tx, item.id, new Date())) {
          throw new ConflictException(
            'This item is reserved by a pending checkout',
          );
        }

        if (
          await hasRentalConflict(tx, item.id, startDate, endDate, day)
        ) {
          throw new ConflictException(
            'This item is already booked during these dates',
          );
        }

        const rental = await tx.rental.create({
          data: {
            userId: customer.id,
            clothingItemId: item.id,
            startDate,
            endDate,
            price: item.rentPrice.mul(countRentalDays(startDate, endDate)),
            status: RentalStatus.PENDING,
            notes: dto.notes?.trim() || null,
          },
        });

        // Same rule as checkout confirm: a rental that has already
        // started takes the item off the shelf right away.
        if (startDate <= day) {
          const itemUpdate = await tx.clothingItem.updateMany({
            where: {
              id: item.id,
              status: ClothingStatus.AVAILABLE,
            },
            data: { status: ClothingStatus.RENTED },
          });

          if (itemUpdate.count !== 1) {
            throw new ConflictException(
              'This clothing item is not available',
            );
          }
        }

        return tx.rental.findUniqueOrThrow({
          where: { id: rental.id },
          include: RENTAL_INCLUDE,
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // ==================== ACTIVATE RENTAL ====================

  // PENDING -> ACTIVE when the customer picks the item up.
  async activate(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const rental = await tx.rental.findUnique({
        where: { id },
        include: {
          checkout: { select: { status: true } },
        },
      });

      if (!rental) {
        throw new NotFoundException('Rental not found');
      }

      if (rental.status !== RentalStatus.PENDING) {
        throw new ConflictException(
          'Only booked (PENDING) rentals can be activated',
        );
      }

      if (rental.checkout && rental.checkout.status !== CheckoutStatus.PAID) {
        throw new ConflictException(
          'This rental has not been paid yet',
        );
      }

      const claimed = await tx.rental.updateMany({
        where: {
          id,
          status: { in: sourcesFor(RENTAL_TRANSITIONS, 'ACTIVE') },
        },
        data: { status: RentalStatus.ACTIVE },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          'Only booked (PENDING) rentals can be activated',
        );
      }

      const moved = await tx.clothingItem.updateMany({
        where: {
          id: rental.clothingItemId,
          status: {
            in: [ClothingStatus.AVAILABLE, ClothingStatus.RENTED],
          },
        },
        data: { status: ClothingStatus.RENTED },
      });

      if (moved.count !== 1) {
        throw new ConflictException(
          'The clothing item is not available to hand over',
        );
      }

      return tx.rental.findUniqueOrThrow({
        where: { id },
        include: RENTAL_INCLUDE,
      });
    });
  }

  // ==================== RETURN RENTAL ====================

  async returnRental(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const rental = await tx.rental.findUnique({
        where: { id },
      });

      if (!rental) {
        throw new NotFoundException('Rental not found');
      }

      const claimed = await tx.rental.updateMany({
        where: {
          id,
          status: { in: sourcesFor(RENTAL_TRANSITIONS, 'RETURNED') },
        },
        data: {
          status: RentalStatus.RETURNED,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          'Rental is not active',
        );
      }

      const moved = await tx.clothingItem.updateMany({
        where: {
          id: rental.clothingItemId,
          status: ClothingStatus.RENTED,
        },
        data: {
          status: ClothingStatus.CLEANING,
        },
      });

      if (moved.count !== 1) {
        throw new ConflictException(
          'Item could not be moved to cleaning',
        );
      }

      await tx.cleaningRecord.create({
        data: {
          clothingItemId: rental.clothingItemId,
          method: 'STANDARD',
          status: CleaningStatus.IN_PROGRESS,
        },
      });

      return {
        message: 'Rental returned, item sent to cleaning',
      };
    });
  }

  // ==================== CANCEL RENTAL ====================

  // Owner or admin. PENDING only. Refunds a wallet-paid rental.
  async cancel(
    id: number,
    user: AuthenticatedUser,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const rental = await tx.rental.findUnique({
          where: { id },
          include: {
            checkout: { select: { id: true, status: true } },
          },
        });

        if (
          !rental ||
          (user.role !== Role.ADMIN && rental.userId !== user.userId)
        ) {
          throw new NotFoundException('Rental not found');
        }

        if (rental.checkout?.status === CheckoutStatus.PENDING) {
          throw new ConflictException(
            'This rental belongs to an unpaid checkout',
          );
        }

        const claimed = await tx.rental.updateMany({
          where: {
            id,
            status: { in: sourcesFor(RENTAL_TRANSITIONS, 'CANCELLED') },
          },
          data: { status: RentalStatus.CANCELLED },
        });

        if (claimed.count !== 1) {
          throw new ConflictException(
            'Only booked (PENDING) rentals can be cancelled',
          );
        }

        // Put the item back on the shelf unless another rental
        // still keeps it out.
        const day = today();
        const otherRental = await tx.rental.findFirst({
          where: {
            clothingItemId: rental.clothingItemId,
            id: { not: id },
            OR: [
              {
                status: {
                  in: [RentalStatus.ACTIVE, RentalStatus.OVERDUE],
                },
              },
              {
                status: RentalStatus.PENDING,
                startDate: { lte: day },
              },
            ],
          },
          select: { id: true },
        });

        if (!otherRental) {
          await tx.clothingItem.updateMany({
            where: {
              id: rental.clothingItemId,
              status: ClothingStatus.RENTED,
            },
            data: { status: ClothingStatus.AVAILABLE },
          });
        }

        let refundAmount = new Prisma.Decimal(0);

        if (rental.checkout?.status === CheckoutStatus.PAID) {
          refundAmount = rental.price;

          await tx.user.update({
            where: { id: rental.userId },
            data: {
              walletBalance: { increment: rental.price },
            },
          });

          // No checkoutId here: that column is unique and already
          // holds the checkout's debit.
          await tx.walletTransaction.create({
            data: {
              userId: rental.userId,
              amount: rental.price,
              type: WalletTransactionType.CREDIT,
              refType: ReferenceType.RENTAL,
              refId: rental.id,
            },
          });
        }

        const updated = await tx.rental.findUniqueOrThrow({
          where: { id },
          include: RENTAL_INCLUDE,
        });

        return {
          ...updated,
          refundAmount,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // ==================== OVERDUE ====================

  // ACTIVE rentals whose end date has passed become OVERDUE.
  async markOverdue(now: Date = new Date()) {
    const result = await this.prisma.rental.updateMany({
      where: {
        status: { in: sourcesFor(RENTAL_TRANSITIONS, 'OVERDUE') },
        endDate: { lt: toUtcDay(now) },
      },
      data: { status: RentalStatus.OVERDUE },
    });

    return result.count;
  }

  // ==================== LIST RENTALS ====================

  findMine(
    user: AuthenticatedUser,
    query: RentalQueryDto,
  ) {
    return this.paginate(
      {
        userId: user.userId,
        ...(query.status && { status: query.status }),
      },
      query,
    );
  }

  findAll(query: RentalQueryDto) {
    const search = query.search?.trim();

    return this.paginate(
      {
        ...(query.status && { status: query.status }),
        ...(query.category && {
          clothingItem: { is: { category: query.category } },
        }),
        ...(search && {
          OR: [
            {
              clothingItem: {
                is: { name: { contains: search, mode: 'insensitive' } },
              },
            },
            {
              user: {
                is: { name: { contains: search, mode: 'insensitive' } },
              },
            },
            { user: { is: { phone: { contains: search } } } },
          ],
        }),
      },
      query,
    );
  }

  private async paginate(
    where: Prisma.RentalWhereInput,
    query: RentalQueryDto,
  ) {
    const { page, limit } = query;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.rental.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          id: 'desc',
        },
        include: RENTAL_INCLUDE,
      }),

      this.prisma.rental.count({
        where,
      }),
    ]);

    return {
      data,
      meta: paginationMeta(
        total,
        page,
        limit,
      ),
    };
  }
}
