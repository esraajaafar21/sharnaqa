
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';
import { ShippingStatusDto } from './dto/shipping-status.dto.js';

import {
  BoxStatus,
  PickupRequestStatus,
  CleaningStatus,
  ClothingStatus,
  SizeExchangeStatus,
} from '../generated/prisma/enums.js';
import type { Prisma } from '../generated/prisma/client.js';
import { paginationMeta } from '../common/utils/pagination.js';
import { AdminBoxesQueryDto } from './dto/admin-boxes-query.dto.js';
import { monthRange, parseBoxId } from './box-filters.js';
import { BOX_ITEMS_INCLUDE } from '../boxes/box-items.include.js';
import {
  DELIVERY_SUBSCRIPTION_SELECT,
  boxDeliveryAddress,
} from '../boxes/box-delivery-address.js';
import { pickupToComplete } from './box-return.js';

import { SchedulePickupDto } from './dto/schedule-pickup.dto.js';

@Injectable()
export class ShippingService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // Parent: Get shipping and return status of their own box.
  async getBoxShippingStatus(
    userId: number,
    boxId: number,
  ): Promise<ShippingStatusDto> {
    const box = await this.prisma.clothingBox.findFirst({
      where: {
        id: boxId,
        subscription: {
          is: {
            userId,
          },
        },
      },
      select: {
        id: true,
        status: true,
        shippedAt: true,
        deliveredAt: true,
        returnedAt: true,
        subscription: {
          select: DELIVERY_SUBSCRIPTION_SELECT,
        },
        pickupRequests: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 1,
          select: {
            status: true,
            scheduledAt: true,
          },
        },
      },
    });

    if (!box) {
      throw new NotFoundException('Box not found');
    }

    const latestPickupRequest =
      box.pickupRequests[0] ?? null;

    return {
      boxId: box.id,
      status: box.status,
      shippedAt: box.shippedAt,
      deliveredAt: box.deliveredAt,
      returnedAt: box.returnedAt,
      address: box.subscription.user.address,
      deliveryAddress: boxDeliveryAddress(box.subscription),
      pickupRequest: latestPickupRequest
        ? {
            status: latestPickupRequest.status,
            scheduledAt: latestPickupRequest.scheduledAt,
          }
        : null,
    };
  }

  // Admin: Mark a prepared box as shipped.
  async shipBox(boxId: number) {
    const result = await this.prisma.clothingBox.updateMany({
      where: {
        id: boxId,
        status: BoxStatus.PREPARING,
      },
      data: {
        status: BoxStatus.SHIPPED,
        shippedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      const box = await this.prisma.clothingBox.findUnique({
        where: { id: boxId },
        select: { id: true },
      });

      if (!box) {
        throw new NotFoundException('Box not found');
      }

      throw new BadRequestException(
        'Only preparing boxes can be shipped',
      );
    }

    return this.prisma.clothingBox.findUnique({
      where: { id: boxId },
    });
  }

  // Admin: Confirm that the box has been delivered.
  async deliverBox(boxId: number) {
    const result = await this.prisma.clothingBox.updateMany({
      where: {
        id: boxId,
        status: BoxStatus.SHIPPED,
      },
      data: {
        status: BoxStatus.DELIVERED,
        deliveredAt: new Date(),
      },
    });

    if (result.count !== 1) {
      const box = await this.prisma.clothingBox.findUnique({
        where: { id: boxId },
        select: { id: true },
      });

      if (!box) {
        throw new NotFoundException('Box not found');
      }

      throw new BadRequestException(
        'Only shipped boxes can be marked as delivered',
      );
    }

    return this.prisma.clothingBox.findUnique({
      where: { id: boxId },
    });
  }

  // Parent: Request pickup for their delivered box.
  async requestPickup(
    userId: number,
    boxId: number,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const box = await tx.clothingBox.findFirst({
            where: {
              id: boxId,
              subscription: {
                is: { userId },
              },
            },
            select: {
              id: true,
              status: true,
            },
          });

          if (!box) {
            throw new NotFoundException('Box not found');
          }

          if (box.status !== BoxStatus.DELIVERED) {
            throw new BadRequestException(
              'Only delivered boxes can be picked up',
            );
          }

          const existingRequest =
            await tx.pickupRequest.findFirst({
              where: {
                boxId,
                status: {
                  in: [
                    PickupRequestStatus.PENDING,
                    PickupRequestStatus.SCHEDULED,
                  ],
                },
              },
              select: {
                id: true,
              },
            });

          if (existingRequest) {
            throw new ConflictException(
              'A pickup request already exists for this box',
            );
          }

          return tx.pickupRequest.create({
            data: {
              boxId,
              status: PickupRequestStatus.PENDING,
            },
          });
        },
        {
          isolationLevel: 'Serializable',
        },
      );
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'A pickup request already exists or the box status changed. Please try again',
        );
      }

      throw error;
    }
  }

  // Admin: Get all pickup requests.
  async getPickupRequests() {
    return this.prisma.pickupRequest.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        box: {
          select: {
            id: true,
            status: true,
            shippedAt: true,
            deliveredAt: true,
            returnedAt: true,
            subscription: {
              select: {
                id: true,
                userId: true,
              },
            },
          },
        },
      },
    });
  }

  // Admin: Schedule a pending pickup request.
  async schedulePickup(
    requestId: number,
    dto: SchedulePickupDto,
  ) {
    const scheduledAt = new Date(dto.scheduledAt);

    if (
      Number.isNaN(scheduledAt.getTime()) ||
      scheduledAt <= new Date()
    ) {
      throw new BadRequestException(
        'Pickup date must be in the future',
      );
    }

    const result = await this.prisma.pickupRequest.updateMany({
      where: {
        id: requestId,
        status: PickupRequestStatus.PENDING,
        box: {
          is: {
            status: BoxStatus.DELIVERED,
          },
        },
      },
      data: {
        status: PickupRequestStatus.SCHEDULED,
        scheduledAt,
      },
    });

    if (result.count !== 1) {
      const request = await this.prisma.pickupRequest.findUnique({
        where: { id: requestId },
        select: { id: true },
      });

      if (!request) {
        throw new NotFoundException(
          'Pickup request not found',
        );
      }

      throw new BadRequestException(
        'Only pending requests for delivered boxes can be scheduled',
      );
    }

    return this.prisma.pickupRequest.findUnique({
      where: { id: requestId },
    });
  }

  // Admin: Cancel or reject a pickup request.
  async cancelPickup(requestId: number) {
    const result = await this.prisma.pickupRequest.updateMany({
      where: {
        id: requestId,
        status: {
          in: [
            PickupRequestStatus.PENDING,
            PickupRequestStatus.SCHEDULED,
          ],
        },
      },
      data: {
        status: PickupRequestStatus.CANCELLED,
        scheduledAt: null,
      },
    });

    if (result.count !== 1) {
      const request = await this.prisma.pickupRequest.findUnique({
        where: { id: requestId },
        select: { id: true },
      });

      if (!request) {
        throw new NotFoundException(
          'Pickup request not found',
        );
      }

      throw new BadRequestException(
        'Only pending or scheduled requests can be cancelled',
      );
    }

    return this.prisma.pickupRequest.findUnique({
      where: { id: requestId },
    });
  }

  // Admin: Confirm that the box has been returned.
  async returnBox(boxId: number) {
    return this.prisma.$transaction(async (tx) => {
      const box = await tx.clothingBox.findUnique({
        where: { id: boxId },
        select: {
          id: true,
          status: true,
          boxItems: {
            select: {
              clothingItemId: true,
            },
          },
        },
      });

      if (!box) {
        throw new NotFoundException('Box not found');
      }

      if (box.status !== BoxStatus.DELIVERED) {
        throw new BadRequestException(
          'Only delivered boxes can be returned',
        );
      }

      // A scheduled or pending pickup is completed by this return.
      // Without one, the box came back by hand and a completed pickup
      // is recorded for it.
      const openRequests = await tx.pickupRequest.findMany({
        where: {
          boxId,
          status: {
            in: [
              PickupRequestStatus.SCHEDULED,
              PickupRequestStatus.PENDING,
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          status: true,
        },
      });

      const pickup = pickupToComplete(openRequests);

      const clothingItemIds = box.boxItems.map(
        (item) => item.clothingItemId,
      );

      // Move all returned items to CLEANING.
      if (clothingItemIds.length > 0) {
        const itemUpdate =
          await tx.clothingItem.updateMany({
            where: {
              id: {
                in: clothingItemIds,
              },
              status: ClothingStatus.IN_BOX,
            },
            data: {
              status: ClothingStatus.CLEANING,
            },
          });

        if (itemUpdate.count !== clothingItemIds.length) {
          throw new ConflictException(
            'One or more clothing items are not in the box or their status has changed',
          );
        }

        // Create a cleaning record for every returned item.
        await tx.cleaningRecord.createMany({
          data: clothingItemIds.map((clothingItemId) => ({
            clothingItemId,
            method: 'BOX_RETURN',
            status: CleaningStatus.IN_PROGRESS,
          })),
        });
      }

      const result = await tx.clothingBox.updateMany({
        where: {
          id: boxId,
          status: BoxStatus.DELIVERED,
        },
        data: {
          status: BoxStatus.RETURNED,
          returnedAt: new Date(),
        },
      });

      if (result.count !== 1) {
        throw new ConflictException(
          'Box status changed. Please try again',
        );
      }

      const now = new Date();

      if ('requestId' in pickup) {
        const request = await tx.pickupRequest.findUniqueOrThrow({
          where: { id: pickup.requestId },
          select: { scheduledAt: true },
        });

        await tx.pickupRequest.update({
          where: {
            id: pickup.requestId,
          },
          data: {
            status: PickupRequestStatus.COMPLETED,
            scheduledAt: request.scheduledAt ?? now,
          },
        });
      } else {
        await tx.pickupRequest.create({
          data: {
            boxId,
            status: PickupRequestStatus.COMPLETED,
            scheduledAt: now,
          },
        });
      }

      // Cancel any other open request for the same box.
      await tx.pickupRequest.updateMany({
        where: {
          boxId,
          status: {
            in: [
              PickupRequestStatus.PENDING,
              PickupRequestStatus.SCHEDULED,
            ],
          },
        },
        data: {
          status: PickupRequestStatus.CANCELLED,
        },
      });

      return tx.clothingBox.findUnique({
        where: { id: boxId },
        include: {
          boxItems: BOX_ITEMS_INCLUDE,
        },
      });
    });
  }

  // Admin: Paginated list of clothing boxes with filters.
  async getAllBoxes(query: AdminBoxesQueryDto) {
    const { page, limit } = query;
    const search = query.search?.trim();
    const boxId = search ? parseBoxId(search) : null;

    const where: Prisma.ClothingBoxWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.planId && {
        subscription: { is: { planId: query.planId } },
      }),
      ...(query.month && { createdAt: monthRange(query.month) }),
      ...(search && {
        OR: [
          ...(boxId !== null ? [{ id: boxId }] : []),
          {
            subscription: {
              is: {
                user: {
                  is: { name: { contains: search, mode: 'insensitive' } },
                },
              },
            },
          },
          {
            subscription: {
              is: {
                child: {
                  is: { name: { contains: search, mode: 'insensitive' } },
                },
              },
            },
          },
        ],
      }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.clothingBox.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          subscription: {
            select: {
              id: true,
              user: {
                select: {
                  id: true,
                  ...DELIVERY_SUBSCRIPTION_SELECT.user.select,
                },
              },
              child: { select: { id: true, name: true, birthDate: true } },
              plan: { select: { id: true, name: true } },
              checkout: DELIVERY_SUBSCRIPTION_SELECT.checkout,
            },
          },
          boxItems: BOX_ITEMS_INCLUDE,
          exchangedFromBox: {
            where: { status: SizeExchangeStatus.PENDING },
            select: { id: true },
          },
        },
      }),
      this.prisma.clothingBox.count({ where }),
    ]);

    const data = rows.map(
      ({
        exchangedFromBox,
        subscription: { checkout, user, ...subscription },
        ...box
      }) => ({
        ...box,
        subscription: {
          ...subscription,
          user: { id: user.id, name: user.name },
        },
        deliveryAddress: boxDeliveryAddress({ checkout, user }),
        hasOpenExchange: exchangedFromBox.length > 0,
      }),
    );

    return {
      data,
      meta: paginationMeta(total, page, limit),
    };
  }
}