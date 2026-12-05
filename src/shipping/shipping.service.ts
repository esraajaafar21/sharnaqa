
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';
import { ShippingStatusDto } from './dto/shipping-status.dto.js';

import {
  BoxStatus,
  PickupRequestStatus,
} from '../generated/prisma/enums.js';

@Injectable()
export class ShippingService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // Get shipping/return status of a box.
  async getBoxShippingStatus(
    userId: number,
    boxId: number,
  ): Promise<ShippingStatusDto> {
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
          status: true,
          shippedAt: true,
          returnedAt: true,
          subscription: {
            select: {
              user: {
                select: {
                  address: true,
                },
              },
            },
          },
        },
      });

    if (!box) {
      throw new NotFoundException('Box not found');
    }

    return {
      boxId: box.id,
      status: box.status,
      shippedAt: box.shippedAt,
      returnedAt: box.returnedAt,
      address: box.subscription.user.address,
    };
  }

  // Mark a prepared box as shipped.
  async shipBox(boxId: number) {
    const box =
      await this.prisma.clothingBox.findUnique({
        where: { id: boxId },
        select: {
          id: true,
          status: true,
        },
      });

    if (!box) {
      throw new NotFoundException('Box not found');
    }

    if (box.status !== BoxStatus.PREPARING) {
      throw new BadRequestException(
        'Only preparing boxes can be shipped',
      );
    }

    const result =
      await this.prisma.clothingBox.updateMany({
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
      throw new BadRequestException(
        'Box status changed. Please try again',
      );
    }

    return this.prisma.clothingBox.findUnique({
      where: { id: boxId },
    });
  }

  // Request pickup for a delivered box.
  async requestPickup(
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
      await this.prisma.pickupRequest.findFirst({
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
      throw new BadRequestException(
        'A pickup request already exists for this box',
      );
    }

    return this.prisma.pickupRequest.create({
      data: {
        boxId,
        status: PickupRequestStatus.PENDING,
      },
    });
  }

  // Confirm box return.
  async returnBox(boxId: number) {
    const box =
      await this.prisma.clothingBox.findUnique({
        where: { id: boxId },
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
        'Only delivered boxes can be returned',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const result =
        await tx.clothingBox.updateMany({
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
        throw new BadRequestException(
          'Box status changed. Please try again',
        );
      }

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
          status: PickupRequestStatus.COMPLETED,
        },
      });

      return tx.clothingBox.findUnique({
        where: { id: boxId },
      });
    });
  }
}
