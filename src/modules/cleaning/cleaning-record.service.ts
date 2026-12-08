
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prismaService.js';

import {
  CleaningStatus,
  ClothingStatus,
} from '../../generated/prisma/enums.js';

@Injectable()
export class CleaningRecordService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.prisma.cleaningRecord.findMany({
      orderBy: {
        id: 'desc',
      },
      include: {
        clothingItem: {
          select: {
            id: true,
            name: true,
            size: true,
            status: true,
          },
        },
      },
    });
  }

  async findOne(id: number) {
    const record =
      await this.prisma.cleaningRecord.findUnique({
        where: {
          id,
        },
        include: {
          clothingItem: {
            select: {
              id: true,
              name: true,
              size: true,
              status: true,
            },
          },
        },
      });

    if (!record) {
      throw new NotFoundException(
        'Cleaning record not found',
      );
    }

    return record;
  }

  async complete(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const record =
        await tx.cleaningRecord.findUnique({
          where: {
            id,
          },
        });

      if (!record) {
        throw new NotFoundException(
          'Cleaning record not found',
        );
      }

      if (
        record.status !== CleaningStatus.IN_PROGRESS
      ) {
        throw new ConflictException(
          'Cleaning record is not in progress',
        );
      }

      const itemUpdate =
        await tx.clothingItem.updateMany({
          where: {
            id: record.clothingItemId,
            status: ClothingStatus.CLEANING,
          },
          data: {
            status: ClothingStatus.AVAILABLE,
          },
        });

      if (itemUpdate.count !== 1) {
        throw new ConflictException(
          'Clothing item is not in cleaning status',
        );
      }

      const recordUpdate =
        await tx.cleaningRecord.updateMany({
          where: {
            id,
            status: CleaningStatus.IN_PROGRESS,
          },
          data: {
            status: CleaningStatus.COMPLETED,
            cleanedAt: new Date(),
          },
        });

      if (recordUpdate.count !== 1) {
        throw new ConflictException(
          'Cleaning record has already been completed',
        );
      }

      return {
        message: 'Cleaning completed successfully',
        record: await tx.cleaningRecord.findUnique({
          where: {
            id,
          },
          include: {
            clothingItem: {
              select: {
                id: true,
                name: true,
                size: true,
                status: true,
              },
            },
          },
        }),
      };
    });
  }
}
