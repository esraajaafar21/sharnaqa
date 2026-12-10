
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';
import { CreateExchangeDto } from './dto/create-exchange.dto.js';
import type {
  AdminExchangesQueryDto,
  CompleteExchangeDto,
} from './dto/admin-exchange.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { paginationMeta } from '../common/utils/pagination.js';
import { canTransition } from '../common/utils/transitions.js';
import { EXCHANGE_TRANSITIONS } from './exchange-rules.js';

import {
  SubscriptionStatus,
  BoxStatus,
  SizeExchangeStatus,
} from '../generated/prisma/enums.js';

const ADMIN_EXCHANGE_INCLUDE = {
  subscription: {
    select: {
      id: true,
      user: { select: { id: true, name: true, phone: true } },
      child: { select: { id: true, name: true, birthDate: true } },
      plan: { select: { id: true, name: true } },
    },
  },
  oldBox: { select: { id: true, status: true, cycleNumber: true } },
  newBox: { select: { id: true, status: true, cycleNumber: true } },
} satisfies Prisma.SizeExchangeInclude;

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

  // ==================== ADMIN ====================

  async findAllForAdmin(query: AdminExchangesQueryDto) {
    const { page, limit } = query;

    const where: Prisma.SizeExchangeWhereInput = {
      ...(query.status && { status: query.status }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.sizeExchange.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: ADMIN_EXCHANGE_INCLUDE,
      }),
      this.prisma.sizeExchange.count({ where }),
    ]);

    return {
      data,
      meta: paginationMeta(total, page, limit),
    };
  }

  approve(exchangeId: number) {
    return this.moveTo(exchangeId, SizeExchangeStatus.APPROVED);
  }

  reject(exchangeId: number) {
    return this.moveTo(exchangeId, SizeExchangeStatus.REJECTED);
  }

  async complete(exchangeId: number, dto: CompleteExchangeDto) {
    if (dto.newBoxId !== undefined) {
      const exchange = await this.prisma.sizeExchange.findUnique({
        where: { id: exchangeId },
        select: { subscriptionId: true, oldBoxId: true },
      });

      if (!exchange) {
        throw new NotFoundException('Exchange request not found');
      }

      const newBox = await this.prisma.clothingBox.findFirst({
        where: {
          id: dto.newBoxId,
          subscriptionId: exchange.subscriptionId,
        },
        select: { id: true },
      });

      if (!newBox || newBox.id === exchange.oldBoxId) {
        throw new BadRequestException(
          'The new box must be another box of the same subscription',
        );
      }
    }

    return this.moveTo(
      exchangeId,
      SizeExchangeStatus.COMPLETED,
      dto.newBoxId,
    );
  }

  private async moveTo(
    exchangeId: number,
    status: SizeExchangeStatus,
    newBoxId?: number,
  ) {
    const exchange = await this.prisma.sizeExchange.findUnique({
      where: { id: exchangeId },
      select: { id: true, status: true },
    });

    if (!exchange) {
      throw new NotFoundException('Exchange request not found');
    }

    if (!canTransition(EXCHANGE_TRANSITIONS, exchange.status, status)) {
      throw new BadRequestException(
        `A ${exchange.status} exchange cannot be changed to ${status}`,
      );
    }

    const claimed = await this.prisma.sizeExchange.updateMany({
      where: { id: exchangeId, status: exchange.status },
      data: {
        status,
        ...(newBoxId !== undefined && { newBoxId }),
      },
    });

    if (claimed.count !== 1) {
      throw new ConflictException(
        'Exchange status changed. Please try again',
      );
    }

    return this.prisma.sizeExchange.findUniqueOrThrow({
      where: { id: exchangeId },
      include: ADMIN_EXCHANGE_INCLUDE,
    });
  }
}