import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prismaService.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  ClothingStatus,
  OrderStatus,
  ReferenceType,
  Role,
  ShipmentStatus,
  WalletTransactionType,
} from '../generated/prisma/enums.js';
import { paginationMeta } from '../common/utils/pagination.js';
import { canTransition } from '../common/utils/transitions.js';
import { CATALOG_ITEM_SELECT } from '../modules/catalog/catalog-item.select.js';
import {
  PURCHASE_TRANSITIONS,
  shipmentStatusFor,
} from '../purchase/purchase-rules.js';
import type { AdminPurchaseStatus } from '../purchase/purchase-rules.js';
import type { CreateAdminDto } from './dto/create-admin.dto.js';
import type { PaginationDto } from '../common/dto/pagination.dto.js';
import type {
  AdminPurchasesQueryDto,
  AdminSearchQueryDto,
  AdminSubscriptionsQueryDto,
  AdminTradeInsQueryDto,
  AvailableItemsQueryDto,
} from './dto/admin-query.dto.js';

const contains = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

const PURCHASE_INCLUDE = {
  user: {
    select: { id: true, name: true, email: true, phone: true },
  },
  clothingItem: {
    include: {
      images: {
        select: { id: true, imageUrl: true },
        orderBy: { id: 'asc' },
      },
    },
  },
  checkout: {
    select: {
      id: true,
      recipientName: true,
      deliveryPhone: true,
      governorate: true,
      area: true,
      detailedAddress: true,
      preferredDeliveryTime: true,
      shipment: {
        select: { id: true, status: true, shippedAt: true, deliveredAt: true },
      },
    },
  },
} satisfies Prisma.PurchaseInclude;

@Injectable()
export class AdminManagementService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== USERS (parents) ====================

  async listUsers(query: AdminSearchQueryDto) {
    const { page, limit } = query;
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      role: Role.PARENT,
      ...(search && {
        OR: [
          { name: contains(search) },
          { email: contains(search) },
          { phone: { contains: search } },
        ],
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          walletBalance: true,
          createdAt: true,
          _count: {
            select: {
              children: true,
              subscriptions: true,
              purchases: true,
              rentals: true,
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
  }

  // ==================== CHILDREN ====================

  async listChildren(query: AdminSearchQueryDto) {
    const { page, limit } = query;
    const search = query.search?.trim();

    const where: Prisma.ChildWhereInput = search
      ? {
          OR: [
            { name: contains(search) },
            { user: { is: { name: contains(search) } } },
            { user: { is: { phone: { contains: search } } } },
          ],
        }
      : {};

    const [data, total] = await this.prisma.$transaction([
      this.prisma.child.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          birthDate: true,
          height: true,
          stylePrefs: true,
          user: { select: { id: true, name: true, phone: true } },
          _count: { select: { subscriptions: true } },
        },
      }),
      this.prisma.child.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
  }

  // ==================== SUBSCRIPTIONS ====================

  async listSubscriptions(query: AdminSubscriptionsQueryDto) {
    const { page, limit } = query;
    const search = query.search?.trim();

    const where: Prisma.SubscriptionWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.planId && { planId: query.planId }),
      ...(search && {
        OR: [
          { user: { is: { name: contains(search) } } },
          { user: { is: { phone: { contains: search } } } },
          { child: { is: { name: contains(search) } } },
        ],
      }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.subscription.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true },
          },
          child: { select: { id: true, name: true, birthDate: true } },
          plan: true,
          _count: { select: { clothingBoxes: true } },
        },
      }),
      this.prisma.subscription.count({ where }),
    ]);

    const data = rows.map(({ _count, ...subscription }) => ({
      ...subscription,
      _count: { boxes: _count.clothingBoxes },
    }));

    return { data, meta: paginationMeta(total, page, limit) };
  }

  // ==================== PURCHASES ====================

  async listPurchases(query: AdminPurchasesQueryDto) {
    const { page, limit } = query;
    const search = query.search?.trim();

    const where: Prisma.PurchaseWhereInput = {
      ...(query.status && { status: query.status }),
      ...(search && {
        OR: [
          { user: { is: { name: contains(search) } } },
          { user: { is: { phone: { contains: search } } } },
          { clothingItem: { is: { name: contains(search) } } },
        ],
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.purchase.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: PURCHASE_INCLUDE,
      }),
      this.prisma.purchase.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
  }

  async updatePurchaseStatus(id: number, status: AdminPurchaseStatus) {
    return this.prisma.$transaction(
      async (tx) => {
        const purchase = await tx.purchase.findUnique({
          where: { id },
        });

        if (!purchase) {
          throw new NotFoundException('Purchase not found');
        }

        if (!canTransition(PURCHASE_TRANSITIONS, purchase.status, status)) {
          throw new BadRequestException(
            `A ${purchase.status} purchase cannot be changed to ${status}`,
          );
        }

        const claimed = await tx.purchase.updateMany({
          where: { id, status: purchase.status },
          data: { status },
        });

        if (claimed.count !== 1) {
          throw new ConflictException(
            'Purchase status changed. Please try again',
          );
        }

        if (status === OrderStatus.CANCELLED) {
          await tx.clothingItem.updateMany({
            where: {
              id: purchase.clothingItemId,
              status: ClothingStatus.SOLD,
            },
            data: { status: ClothingStatus.AVAILABLE },
          });

          // Only a paid purchase took money from the wallet.
          if (purchase.status !== OrderStatus.PENDING) {
            await tx.user.update({
              where: { id: purchase.userId },
              data: { walletBalance: { increment: purchase.price } },
            });

            await tx.walletTransaction.create({
              data: {
                userId: purchase.userId,
                amount: purchase.price,
                type: WalletTransactionType.CREDIT,
                refType: ReferenceType.PURCHASE,
                refId: purchase.id,
              },
            });
          }
        }

        if (purchase.checkoutId) {
          await this.syncShipment(tx, purchase.checkoutId);
        }

        return tx.purchase.findUniqueOrThrow({
          where: { id },
          include: PURCHASE_INCLUDE,
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // The checkout's shipment follows its purchases.
  private async syncShipment(
    tx: Prisma.TransactionClient,
    checkoutId: number,
  ) {
    const purchases = await tx.purchase.findMany({
      where: { checkoutId },
      select: { status: true },
    });

    const next = shipmentStatusFor(purchases.map((p) => p.status));

    if (!next) {
      return;
    }

    const now = new Date();

    await tx.shipment.updateMany({
      where: { checkoutId, shippedAt: null },
      data: { shippedAt: now },
    });

    await tx.shipment.updateMany({
      where: { checkoutId },
      data:
        next === 'DELIVERED'
          ? { status: ShipmentStatus.DELIVERED, deliveredAt: now }
          : { status: ShipmentStatus.SHIPPED },
    });
  }

  // ==================== TEAM ====================

  async listTeam(query: PaginationDto) {
    const { page, limit } = query;
    const where: Prisma.UserWhereInput = { role: Role.ADMIN };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { id: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
  }

  async createTeamMember(dto: CreateAdminDto) {
    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone.trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Email or phone is already in use');
    }

    return this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        phone,
        password: await bcrypt.hash(dto.password, 12),
        role: Role.ADMIN,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });
  }

  // ==================== TRADE-INS ====================

  async listTradeIns(query: AdminTradeInsQueryDto) {
    const { page, limit } = query;

    const where: Prisma.TradeInWhereInput = {
      ...(query.status && { status: query.status }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.tradeIn.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true },
          },
          images: true,
          clothingItems: { include: { images: true } },
        },
      }),
      this.prisma.tradeIn.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
  }

  // ==================== AVAILABLE ITEMS (pickers) ====================

  async listAvailableItems(query: AvailableItemsQueryDto) {
    const { page, limit } = query;
    const search = query.search?.trim();

    const where: Prisma.ClothingItemWhereInput = {
      status: ClothingStatus.AVAILABLE,
      ...(query.size && { size: query.size }),
      ...(query.category && { category: query.category }),
      ...(search && {
        OR: [{ name: contains(search) }, { brand: contains(search) }],
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.clothingItem.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: CATALOG_ITEM_SELECT,
      }),
      this.prisma.clothingItem.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
  }
}
