import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prismaService.js';

import type { CreateDeliveryAreaDto } from './dto/create-delivery-area.dto.js';
import type { UpdateDeliveryAreaDto } from './dto/update-delivery-area.dto.js';

@Injectable()
export class DeliveryAreaService {
  constructor(private readonly prisma: PrismaService) {}

  // المناطق الفعالة للفرونت
  async findActive() {
    return this.prisma.deliveryArea.findMany({
      where: {
        isActive: true,
      },
      orderBy: [
        { governorate: 'asc' },
        { area: 'asc' },
      ],
      select: {
        id: true,
        governorate: true,
        area: true,
        shippingFee: true,
      },
    });
  }

  // جميع المناطق للأدمن
  async findAll() {
    return this.prisma.deliveryArea.findMany({
      orderBy: [
        { governorate: 'asc' },
        { area: 'asc' },
      ],
    });
  }

  // إضافة منطقة
  async create(dto: CreateDeliveryAreaDto) {
    try {
      return await this.prisma.deliveryArea.create({
        data: {
          governorate: dto.governorate.trim(),
          area: dto.area.trim(),
          shippingFee: dto.shippingFee,
        },
      });
    } catch (error) {
      this.handleUniqueError(error);
      throw error;
    }
  }

  // تعديل منطقة أو رسومها أو حالتها
  async update(
    id: number,
    dto: UpdateDeliveryAreaDto,
  ) {
    const existing = await this.prisma.deliveryArea.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Delivery area not found');
    }

    const data = {
      ...(dto.governorate !== undefined && {
        governorate: dto.governorate.trim(),
      }),
      ...(dto.area !== undefined && {
        area: dto.area.trim(),
      }),
      ...(dto.shippingFee !== undefined && {
        shippingFee: dto.shippingFee,
      }),
      ...(dto.isActive !== undefined && {
        isActive: dto.isActive,
      }),
    };

    try {
      return await this.prisma.deliveryArea.update({
        where: { id },
        data,
      });
    } catch (error) {
      this.handleUniqueError(error);
      throw error;
    }
  }

  private handleUniqueError(error: unknown): void {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'This delivery area already exists in this governorate',
      );
    }
  }
}