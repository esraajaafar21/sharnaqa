
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prismaService.js';

import { CreateTradeInDto } from './dto/create-trade-in.dto.js';
import { ApproveTradeInDto } from './dto/approve-trade-in.dto.js';
import { approvedItemDetails } from './trade-in-rules.js';

import {
  Role,
  TradeInStatus,
  WalletTransactionType,
  ReferenceType,
  ClothingStatus,
} from '../../generated/prisma/enums.js';

import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';

import { unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';

@Injectable()
export class TradeInService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async deleteUploadedFiles(
    files: Express.Multer.File[],
  ) {
    await Promise.all(
      files.map((file) =>
        unlink(file.path).catch(() => undefined),
      ),
    );
  }

  async create(
    dto: CreateTradeInDto,
    user: AuthenticatedUser,
    files: Express.Multer.File[],
  ) {
    if (user.role !== Role.PARENT) {
      await this.deleteUploadedFiles(files);

      throw new ForbiddenException(
        'Only parents can create trade-in requests',
      );
    }

    // New requests must always include size and condition.
    if (!dto.size || !dto.condition) {
      await this.deleteUploadedFiles(files);

      throw new BadRequestException(
        'Trade-in size and condition are required',
      );
    }

    try {
      return await this.prisma.tradeIn.create({
        data: {
          userId: user.userId,
          description: dto.description,
          size: dto.size,
          condition: dto.condition,
          brand: dto.brand ?? null,
          category: dto.category ?? null,
          color: dto.color ?? null,
          status: TradeInStatus.PENDING,
          images: {
            create: files.map((file) => ({
              imageUrl: `/uploads/trade-in/${file.filename}`,
            })),
          },
        },
        include: {
          images: true,
        },
      });
    } catch (error) {
      await this.deleteUploadedFiles(files);
      throw error;
    }
  }

  async findMine(user: AuthenticatedUser) {
    if (user.role !== Role.PARENT) {
      throw new ForbiddenException(
        'Only parents can view their own trade-in requests',
      );
    }

    return this.prisma.tradeIn.findMany({
      where: {
        userId: user.userId,
      },
      include: {
        images: true,
        clothingItems: {
          include: {
            images: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findAll() {
    return this.prisma.tradeIn.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        images: true,
        clothingItems: {
          include: {
            images: true,
          },
        },
      },
    });
  }

  async approve(
    id: number,
    dto: ApproveTradeInDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.tradeIn.findUnique({
        where: {
          id,
        },
        include: {
          images: true,
        },
      });

      if (!request) {
        throw new NotFoundException(
          'Trade-in request not found',
        );
      }

      if (request.status !== TradeInStatus.PENDING) {
        throw new BadRequestException(
          'This trade-in request has already been processed',
        );
      }

      // Old records may have null size or condition.
      // They must be completed before approval.
      if (!request.size || !request.condition) {
        throw new BadRequestException(
          'This trade-in request is missing size or condition. Complete its data before approval',
        );
      }

      const details = approvedItemDetails(request, dto);

      const updated = await tx.tradeIn.updateMany({
        where: {
          id,
          status: TradeInStatus.PENDING,
        },
        data: {
          status: TradeInStatus.APPROVED,
          creditValue: dto.creditValue,
        },
      });

      if (updated.count !== 1) {
        throw new BadRequestException(
          'This trade-in request has already been processed',
        );
      }

      // Create the clothing item in the catalog.
      await tx.clothingItem.create({
        data: {
          name: dto.name,
          brand: details.brand,
          category: details.category,
          color: details.color,
          size: request.size,
          condition: request.condition,
          salePrice: dto.salePrice,
          rentPrice: dto.rentPrice,
          status: ClothingStatus.AVAILABLE,
          sourceTradeInId: request.id,

          // Copy trade-in images to the catalog item.
          images: {
            create: request.images.map((image) => ({
              imageUrl: image.imageUrl,
            })),
          },
        },
        include: {
          images: true,
        },
      });

      // Add the approved amount to the parent's wallet.
      await tx.user.update({
        where: {
          id: request.userId,
        },
        data: {
          walletBalance: {
            increment: dto.creditValue,
          },
        },
      });

      // Record the wallet credit.
      await tx.walletTransaction.create({
        data: {
          userId: request.userId,
          amount: dto.creditValue,
          type: WalletTransactionType.CREDIT,
          refType: ReferenceType.TRADE_IN,
          refId: request.id,
        },
      });

      return tx.tradeIn.findUnique({
        where: {
          id,
        },
        include: {
          images: true,
          clothingItems: {
            include: {
              images: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              walletBalance: true,
            },
          },
        },
      });
    });
  }

  async reject(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.tradeIn.findUnique({
        where: {
          id,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!request) {
        throw new NotFoundException(
          'Trade-in request not found',
        );
      }

      if (request.status !== TradeInStatus.PENDING) {
        throw new BadRequestException(
          'This trade-in request has already been processed',
        );
      }

      const updated = await tx.tradeIn.updateMany({
        where: {
          id,
          status: TradeInStatus.PENDING,
        },
        data: {
          status: TradeInStatus.REJECTED,
        },
      });

      if (updated.count !== 1) {
        throw new BadRequestException(
          'This trade-in request has already been processed',
        );
      }

      return tx.tradeIn.findUnique({
        where: {
          id,
        },
        include: {
          images: true,
        },
      });
    });
  }

  async findOne(
    id: number,
    user: AuthenticatedUser,
  ) {
    const record = await this.prisma.tradeIn.findUnique({
      where: {
        id,
      },
      include: {
        images: true,
        clothingItems: {
          include: {
            images: true,
          },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(
        'Trade-in request not found',
      );
    }

    if (
      user.role !== Role.ADMIN &&
      record.userId !== user.userId
    ) {
      throw new ForbiddenException(
        'You cannot access this trade-in request',
      );
    }

    return record;
  }

  async remove(id: number) {
    const record = await this.prisma.tradeIn.findUnique({
      where: {
        id,
      },
      include: {
        images: true,
      },
    });

    if (!record) {
      throw new NotFoundException(
        'Trade-in request not found',
      );
    }

    await this.prisma.tradeIn.delete({
      where: {
        id,
      },
    });

    await Promise.all(
      record.images.map((image) =>
        unlink(
          join(
            process.cwd(),
            'uploads',
            'trade-in',
            basename(image.imageUrl),
          ),
        ).catch(() => undefined),
      ),
    );

    return {
      message: 'Trade-in request deleted successfully',
    };
  }
}
