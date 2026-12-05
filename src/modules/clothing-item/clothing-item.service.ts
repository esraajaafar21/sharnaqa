
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { CreateClothingItemDto } from './dto/create-clothing-item.dto.js';
import { ItemQueryDto } from './dto/item-query.dto.js';
import { PrismaService } from '../../prisma/prismaService.js';

import { Prisma } from '../../generated/prisma/client.js';

@Injectable()
export class ClothingItemService {
  constructor(private readonly prisma: PrismaService) {}

  private async deleteLocalFiles(files: Express.Multer.File[]) {
    await Promise.allSettled(
      files.map((file) =>
        unlink(
          join(
            process.cwd(),
            'uploads',
            'clothing-item',
            basename(file.filename),
          ),
        ),
      ),
    );
  }

  async create(dto: CreateClothingItemDto) {
    return this.prisma.clothingItem.create({
      data: {
        name: dto.name,
        category: dto.category,
        size: dto.size,
        condition: dto.condition,
        salePrice: dto.salePrice,
        rentPrice: dto.rentPrice,
        status: dto.status,
        sourceTradeInId: dto.sourceTradeInId,
      },
      include: {
        images: true,
      },
    });
  }

  async uploadImages(id: number, files: Express.Multer.File[]) {
    if (!files.length) {
      throw new BadRequestException('Please upload at least one image');
    }

    try {
      const item = await this.prisma.clothingItem.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!item) {
        throw new NotFoundException('Clothing item not found');
      }

      return await this.prisma.clothingItem.update({
        where: { id },
        data: {
          images: {
            create: files.map((file) => ({
              imageUrl: `/uploads/clothing-item/${file.filename}`,
            })),
          },
        },
        include: {
          images: true,
        },
      });
    } catch (error) {
      await this.deleteLocalFiles(files);
      throw error;
    }
  }

  async findAll(query: ItemQueryDto) {
    const {
      page = 1,
      limit = 10,
      status,
      category,
      size,
      search,
    } = query;

    const where: Prisma.ClothingItemWhereInput = {
      ...(status && { status }),
      ...(category && {
        category: {
          contains: category,
          mode: 'insensitive',
        },
      }),
      ...(size && {
        size: {
          equals: size,
          mode: 'insensitive',
        },
      }),
      ...(search && {
        name: {
          contains: search,
          mode: 'insensitive',
        },
      }),
    };

    const skip = (page - 1) * limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.clothingItem.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          images: true,
        },
      }),
      this.prisma.clothingItem.count({
        where,
      }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const record = await this.prisma.clothingItem.findUnique({
      where: { id },
      include: {
        images: true,
      },
    });

    if (!record) {
      throw new NotFoundException('Clothing item not found');
    }

    return record;
  }

  async remove(id: number) {
    const record = await this.findOne(id);

    await this.prisma.clothingItem.delete({
      where: { id },
    });

    await Promise.allSettled(
      record.images.map((image) =>
        unlink(
          join(
            process.cwd(),
            'uploads',
            'clothing-item',
            basename(image.imageUrl),
          ),
        ),
      ),
    );

    return {
      message: 'Clothing item deleted successfully',
    };
  }
}
