
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client.js';
import { BoxesQueryDto } from './dto/boxes-query.dto.js';
import { CreateBoxDto } from './dto/create-box.dto.js';
import { UpdateBoxItemsDto } from './dto/update-box.dto.js';
import { PrismaService } from '../prisma/prismaService.js';
import { BOX_ITEMS_INCLUDE } from './box-items.include.js';
import {
  DELIVERY_SUBSCRIPTION_SELECT,
  boxDeliveryAddress,
} from './box-delivery-address.js';

@Injectable()
export class BoxesService {
  constructor(private readonly prisma: PrismaService) {}

  private getTodayDate() {
    const now = new Date();

    return new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
      ),
    );
  }

  // Create a new monthly clothing box (Admin).
  async createBox(dto: CreateBoxDto) {
    if (
      new Set(dto.clothingItemIds).size !==
      dto.clothingItemIds.length
    ) {
      throw new BadRequestException(
        'Duplicate clothing item IDs are not allowed',
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        const subscription =
          await tx.subscription.findUnique({
            where: {
              id: dto.subscriptionId,
            },
            select: {
              id: true,
              status: true,
              startDate: true,
              endDate: true,
              plan: {
                select: {
                  itemsCount: true,
                  durationMonths: true,
                },
              },
              monthlyPayments: {
                select: {
                  cycleNumber: true,
                  status: true,
                  dueAt: true,
                },
                orderBy: {
                  cycleNumber: 'asc',
                },
              },
              clothingBoxes: {
                orderBy: {
                  cycleNumber: 'desc',
                },
                take: 1,
                select: {
                  id: true,
                  cycleNumber: true,
                  status: true,
                },
              },
            },
          });

        if (!subscription) {
          throw new NotFoundException(
            'Subscription not found',
          );
        }

        if (subscription.status !== 'ACTIVE') {
          throw new BadRequestException(
            'Subscription is not active',
          );
        }

        // Do not create boxes after subscription expiration.
        if (this.getTodayDate() >= subscription.endDate) {
          throw new BadRequestException(
            'Subscription has expired. No more boxes can be created',
          );
        }

        const allowedCycles =
          subscription.plan.durationMonths;

        if (
          ![6, 12, 24].includes(allowedCycles)
        ) {
          throw new BadRequestException(
            'Invalid subscription duration',
          );
        }

        const previousBox =
          subscription.clothingBoxes[0];

        const nextCycleNumber = previousBox
          ? previousBox.cycleNumber + 1
          : 1;

        // Do not exceed the plan duration.
        if (nextCycleNumber > allowedCycles) {
          throw new BadRequestException(
            'All monthly subscription boxes have already been created',
          );
        }

        // The previous box must be returned first.
        if (
          previousBox &&
          previousBox.status !== 'RETURNED'
        ) {
          throw new BadRequestException(
            'The previous box must be returned before creating the next box',
          );
        }

        // Check that this month's payment exists.
        const monthlyPayment =
          subscription.monthlyPayments.find(
            (payment) =>
              payment.cycleNumber === nextCycleNumber,
          );

        if (!monthlyPayment) {
          throw new BadRequestException(
            'Monthly payment record not found for this cycle',
          );
        }

        // The monthly payment must be paid before preparing the box.
        if (monthlyPayment.status !== 'PAID') {
          throw new BadRequestException(
            'The monthly subscription payment must be completed before creating this box',
          );
        }

        // Check plan item limit.
        if (
          dto.clothingItemIds.length >
          subscription.plan.itemsCount
        ) {
          throw new BadRequestException(
            'Number of clothing items exceeds the subscription plan limit',
          );
        }

        // Check clothing items availability.
        const items = await tx.clothingItem.findMany({
          where: {
            id: {
              in: dto.clothingItemIds,
            },
            status: 'AVAILABLE',
          },
          select: {
            id: true,
          },
        });

        if (
          items.length !== dto.clothingItemIds.length
        ) {
          throw new BadRequestException(
            'Some clothing items do not exist or are not available',
          );
        }

        // Reserve clothing items.
        const updatedItems =
          await tx.clothingItem.updateMany({
            where: {
              id: {
                in: dto.clothingItemIds,
              },
              status: 'AVAILABLE',
            },
            data: {
              status: 'IN_BOX',
            },
          });

        if (
          updatedItems.count !==
          dto.clothingItemIds.length
        ) {
          throw new BadRequestException(
            'Some clothing items are no longer available',
          );
        }

        // Create the next monthly box.
        return tx.clothingBox.create({
          data: {
            subscriptionId: dto.subscriptionId,
            cycleNumber: nextCycleNumber,
            boxItems: {
              create: dto.clothingItemIds.map((id) => ({
                clothingItemId: id,
              })),
            },
          },
          include: {
            boxItems: BOX_ITEMS_INCLUDE,
            subscription: true,
          },
        });
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  // Get all boxes belonging to the parent.
  async findAll(
    userId: number,
    dto: BoxesQueryDto,
  ) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;

    const where = {
      subscription: {
        is: {
          userId,
        },
      },
      ...(dto.status && {
        status: dto.status,
      }),
    };

    const [boxes, total] =
      await this.prisma.$transaction([
        this.prisma.clothingBox.findMany({
          where,
          include: {
            boxItems: BOX_ITEMS_INCLUDE,
            subscription: {
              select: DELIVERY_SUBSCRIPTION_SELECT,
            },
          },
          orderBy: [
            {
              createdAt: 'desc',
            },
            {
              cycleNumber: 'desc',
            },
          ],
          skip: (page - 1) * limit,
          take: limit,
        }),

        this.prisma.clothingBox.count({
          where,
        }),
      ]);

    return {
      data: boxes.map(({ subscription, ...box }) => ({
        ...box,
        deliveryAddress: boxDeliveryAddress(subscription),
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get a specific box belonging to the parent.
  async findOne(
    userId: number,
    boxId: number,
  ) {
    const box =
      await this.prisma.clothingBox.findFirst({
        where: {
          id: boxId,
          subscription: {
            is: {
              userId,
            },
          },
        },
        include: {
          boxItems: BOX_ITEMS_INCLUDE,
          subscription: {
            include: DELIVERY_SUBSCRIPTION_SELECT,
          },
        },
      });

    if (!box) {
      throw new NotFoundException('Box not found');
    }

    const {
      subscription: { checkout, user, ...subscription },
      ...rest
    } = box;

    return {
      ...rest,
      subscription,
      deliveryAddress: boxDeliveryAddress({ checkout, user }),
    };
  }

  // Update box items before shipping (Parent).
  async updateItems(
    userId: number,
    boxId: number,
    dto: UpdateBoxItemsDto,
  ) {
    if (
      new Set(dto.clothingItemIds).size !==
      dto.clothingItemIds.length
    ) {
      throw new BadRequestException(
        'Duplicate clothing item IDs are not allowed',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const box = await tx.clothingBox.findFirst({
        where: {
          id: boxId,
          subscription: {
            is: {
              userId,
            },
          },
        },
        include: {
          boxItems: {
            select: {
              clothingItemId: true,
            },
          },
          subscription: {
            select: {
              plan: {
                select: {
                  itemsCount: true,
                },
              },
            },
          },
        },
      });

      if (!box) {
        throw new NotFoundException('Box not found');
      }

      if (box.status !== 'PREPARING') {
        throw new BadRequestException(
          'Box items can only be updated before shipping',
        );
      }

      if (
        dto.clothingItemIds.length >
        box.subscription.plan.itemsCount
      ) {
        throw new BadRequestException(
          'Number of clothing items exceeds the subscription plan limit',
        );
      }

      const oldIds = box.boxItems.map(
        (item) => item.clothingItemId,
      );

      const removedIds = oldIds.filter(
        (id) => !dto.clothingItemIds.includes(id),
      );

      const addedIds = dto.clothingItemIds.filter(
        (id) => !oldIds.includes(id),
      );

      if (addedIds.length > 0) {
        const availableItems =
          await tx.clothingItem.findMany({
            where: {
              id: {
                in: addedIds,
              },
              status: 'AVAILABLE',
            },
            select: {
              id: true,
            },
          });

        if (
          availableItems.length !== addedIds.length
        ) {
          throw new BadRequestException(
            'Some new clothing items are not available',
          );
        }
      }

      if (removedIds.length > 0) {
        const releasedItems =
          await tx.clothingItem.updateMany({
            where: {
              id: {
                in: removedIds,
              },
              status: 'IN_BOX',
            },
            data: {
              status: 'AVAILABLE',
            },
          });

        if (
          releasedItems.count !== removedIds.length
        ) {
          throw new BadRequestException(
            'Could not release some removed clothing items',
          );
        }
      }

      if (addedIds.length > 0) {
        const reservedItems =
          await tx.clothingItem.updateMany({
            where: {
              id: {
                in: addedIds,
              },
              status: 'AVAILABLE',
            },
            data: {
              status: 'IN_BOX',
            },
          });

        if (
          reservedItems.count !== addedIds.length
        ) {
          throw new BadRequestException(
            'Some clothing items are no longer available',
          );
        }
      }

      await tx.boxItem.deleteMany({
        where: {
          boxId,
        },
      });

      if (dto.clothingItemIds.length > 0) {
        await tx.boxItem.createMany({
          data: dto.clothingItemIds.map((id) => ({
            boxId,
            clothingItemId: id,
          })),
        });
      }

      return tx.clothingBox.findUnique({
        where: {
          id: boxId,
        },
        include: {
          boxItems: BOX_ITEMS_INCLUDE,
        },
      });
    });
  }

  // Parent confirms receipt of the box.
  async confirmReceipt(
    userId: number,
    boxId: number,
  ) {
    const updatedBox =
      await this.prisma.clothingBox.updateMany({
        where: {
          id: boxId,
          status: 'SHIPPED',
          subscription: {
            is: {
              userId,
            },
          },
        },
        data: {
          status: 'DELIVERED',
          deliveredAt: new Date(),
        },
      });

    if (updatedBox.count === 0) {
      const box =
        await this.prisma.clothingBox.findFirst({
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
          },
        });

      if (!box) {
        throw new NotFoundException('Box not found');
      }

      throw new BadRequestException(
        'Only shipped boxes can be confirmed',
      );
    }

    return this.prisma.clothingBox.findUnique({
      where: {
        id: boxId,
      },
      include: {
        boxItems: BOX_ITEMS_INCLUDE,
      },
    });
  }
}
