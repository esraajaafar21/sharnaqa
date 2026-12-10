
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';

import {
  CreateClothingItemDto,
  UpdateClothingItemDto,
} from './dto/create-clothing-item.dto.js';
import { ItemQueryDto } from './dto/item-query.dto.js';
import { buildItemListWhere } from './item-filters.js';
import { itemImageFilePath } from './item-images.js';
import { PrismaService } from '../../prisma/prismaService.js';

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
        description: dto.description,
        brand: dto.brand,
        color: dto.color,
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

  async update(id: number, dto: UpdateClothingItemDto) {
    await this.findOne(id);

    return this.prisma.clothingItem.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.brand !== undefined && { brand: dto.brand }),
        ...(dto.color !== undefined && { color: dto.color }),
        ...(dto.category !== undefined && { category: dto.category }),
        ...(dto.size !== undefined && { size: dto.size }),
        ...(dto.condition !== undefined && { condition: dto.condition }),
        ...(dto.salePrice !== undefined && { salePrice: dto.salePrice }),
        ...(dto.rentPrice !== undefined && { rentPrice: dto.rentPrice }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.sourceTradeInId !== undefined && {
          sourceTradeInId: dto.sourceTradeInId,
        }),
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

  // Admin: delete one image of an item and return the item.
  async removeImage(id: number, imageId: number) {
    const image = await this.prisma.clothingItemImage.findFirst({
      where: {
        id: imageId,
        clothingItemId: id,
      },
      select: {
        id: true,
        imageUrl: true,
      },
    });

    if (!image) {
      throw new NotFoundException('Image not found');
    }

    await this.prisma.clothingItemImage.delete({
      where: { id: image.id },
    });

    await this.deleteImageFileIfUnused(image.imageUrl);

    return this.findOne(id);
  }

  // Call after the image rows are gone. The seed and trade-in approval
  // can point several rows at one file, so the file goes only when no
  // other item image or trade-in image uses it. Trade-in files are
  // never deleted from here.
  private async deleteImageFileIfUnused(imageUrl: string) {
    const filePath = itemImageFilePath(imageUrl);

    if (!filePath) {
      return;
    }

    const [itemImages, tradeInImages] = await Promise.all([
      this.prisma.clothingItemImage.count({ where: { imageUrl } }),
      this.prisma.tradeInImage.count({ where: { imageUrl } }),
    ]);

    if (itemImages === 0 && tradeInImages === 0) {
      await unlink(filePath).catch(() => undefined);
    }
  }

  async findAll(query: ItemQueryDto) {
    const {
      page = 1,
      limit = 10,
    } = query;

    const where = buildItemListWhere(query);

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

    // The image rows go with the item (cascade).
    await this.prisma.clothingItem.delete({
      where: { id },
    });

    const imageUrls = new Set(record.images.map((image) => image.imageUrl));

    for (const imageUrl of imageUrls) {
      await this.deleteImageFileIfUnused(imageUrl);
    }

    return {
      message: 'Clothing item deleted successfully',
    };
  }
}
