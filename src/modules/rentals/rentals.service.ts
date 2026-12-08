import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  CreateRentalDto,
  RentalQueryDto,
} from './dto/rental.dto.js';
import { PrismaService } from '../../prisma/prismaService.js';
import { AuthenticatedUser } from '../../auth/jwt.strategy.js';
import { CleaningStatus, ClothingStatus, Prisma, RentalStatus } from '../../generated/prisma/client.js';
import { paginationMeta } from '../../common/utils/pagination.js';

@Injectable()
export class RentalsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ==================== CREATE RENTAL ====================

  async create(
    _dto: CreateRentalDto,
    _user: AuthenticatedUser,
  ) {
    throw new BadRequestException(
      'Rentals must be added to the cart and paid through checkout',
    );
  }

  // ==================== ACTIVATE RENTAL ====================

  async activate(_id: number) {
    throw new ConflictException(
      'Rentals are activated automatically after checkout payment',
    );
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
          status: {
            in: [
              RentalStatus.ACTIVE,
              RentalStatus.OVERDUE,
            ],
          },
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

  async cancel(
    _id: number,
    _user: AuthenticatedUser,
  ) {
    throw new ConflictException(
      'A rental cannot be cancelled separately from its checkout',
    );
  }

  // ==================== LIST RENTALS ====================

  findMine(
    user: AuthenticatedUser,
    query: RentalQueryDto,
  ) {
    return this.paginate(
      {
        userId: user.userId,
      },
      query,
    );
  }

  findAll(query: RentalQueryDto) {
    return this.paginate({}, query);
  }

  private async paginate(
    base: Prisma.RentalWhereInput,
    query: RentalQueryDto,
  ) {
    const {
      page = 1,
      limit = 10,
      status,
    } = query;

    const where: Prisma.RentalWhereInput = {
      ...base,
      ...(status && { status }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.rental.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          id: 'desc',
        },
        include: {
          clothingItem: {
            select: {
              id: true,
              name: true,
              size: true,
            },
          },
        },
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