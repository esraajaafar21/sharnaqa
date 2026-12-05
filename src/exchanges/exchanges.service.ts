
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';
import { CreateExchangeDto } from './dto/create-exchange.dto.js';

import {
  SubscriptionStatus,
  BoxStatus,
  SizeExchangeStatus,
} from '../generated/prisma/enums.js';

@Injectable()
export class ExchangesService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async create(userId: number, dto: CreateExchangeDto) {
    const subscription =
      await this.prisma.subscription.findFirst({
        where: {
          id: dto.subscriptionId,
          userId,
        },
        select: {
          id: true,
          status: true,
        },
      });

    if (!subscription) {
      throw new NotFoundException(
        'Subscription not found',
      );
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new BadRequestException(
        'Subscription is not active',
      );
    }

    const oldBox =
      await this.prisma.clothingBox.findFirst({
        where: {
          id: dto.oldBoxId,
          subscriptionId: dto.subscriptionId,
        },
        select: {
          id: true,
          status: true,
        },
      });

    if (!oldBox) {
      throw new NotFoundException('Box not found');
    }

    if (oldBox.status !== BoxStatus.DELIVERED) {
      throw new BadRequestException(
        'Only delivered boxes can be exchanged',
      );
    }

    const existingExchange =
      await this.prisma.sizeExchange.findFirst({
        where: {
          oldBoxId: dto.oldBoxId,
          status: SizeExchangeStatus.PENDING,
        },
        select: {
          id: true,
        },
      });

    if (existingExchange) {
      throw new BadRequestException(
        'There is already a pending exchange request for this box',
      );
    }

    return this.prisma.sizeExchange.create({
      data: {
        subscriptionId: dto.subscriptionId,
        oldBoxId: dto.oldBoxId,
        reason: dto.reason,
        status: SizeExchangeStatus.PENDING,
      },
    });
  }

  async findAll(userId: number) {
    return this.prisma.sizeExchange.findMany({
      where: {
        subscription: {
          is: {
            userId,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(userId: number, exchangeId: number) {
    const exchange =
      await this.prisma.sizeExchange.findFirst({
        where: {
          id: exchangeId,
          subscription: {
            is: {
              userId,
            },
          },
        },
        include: {
          oldBox: {
            select: {
              id: true,
              status: true,
            },
          },
          newBox: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });

    if (!exchange) {
      throw new NotFoundException(
        'Exchange request not found',
      );
    }

    return exchange;
  }

  async cancel(userId: number, exchangeId: number) {
    const exchange =
      await this.prisma.sizeExchange.findFirst({
        where: {
          id: exchangeId,
          subscription: {
            is: {
              userId,
            },
          },
        },
        select: {
          id: true,
          status: true,
        },
      });

    if (!exchange) {
      throw new NotFoundException(
        'Exchange request not found',
      );
    }

    if (exchange.status !== SizeExchangeStatus.PENDING) {
      throw new BadRequestException(
        'Only pending exchange requests can be cancelled',
      );
    }

    return this.prisma.sizeExchange.update({
      where: {
        id: exchangeId,
      },
      data: {
        status: SizeExchangeStatus.REJECTED,
      },
    });
  }
}
