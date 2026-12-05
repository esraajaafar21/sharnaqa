
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';
import { PurchaseQueryDto } from './dto/purchase-query.dto.js';

@Injectable()
export class PurchaseService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findMine(
    userId: number,
    query: PurchaseQueryDto,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where = {
      userId,
      ...(query.status ? { status: query.status } : {}),
    };

    const [purchases, total] = await this.prisma.$transaction([
      this.prisma.purchase.findMany({
        where,
        include: {
          clothingItem: {
            include: {
              images: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.purchase.count({ where }),
    ]);

    return {
      purchases,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(userId: number, purchaseId: number) {
    const purchase = await this.prisma.purchase.findFirst({
      where: {
        id: purchaseId,
        userId,
      },
      include: {
        clothingItem: {
          include: {
            images: true,
          },
        },
      },
    });

    if (!purchase) {
      throw new NotFoundException('Purchase not found');
    }

    return purchase;
  }
}
