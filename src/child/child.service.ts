import {Injectable,NotFoundException,} from '@nestjs/common';
import { CreateChildDto } from './dto/create-child.dto.js';
import { UpdateChildDto } from './dto/update-child.dto.js';
import { PrismaService } from '../prisma/prismaService.js';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import type { Cache } from 'cache-manager';
@Injectable()
export class ChildService {
  constructor(
    private readonly prisma: PrismaService, 
    @Inject(CACHE_MANAGER)
  private readonly cacheManager: Cache,
  ) {}
private async invalidateChildrenCache(userId: number) {
  await this.cacheManager.del(`children-${userId}`);
}
  async create(userId: number, dto: CreateChildDto) {
  const child = await this.prisma.child.create({
    data: {
      userId,
      name: dto.name,
      birthDate: new Date(dto.birthDate),
      height: dto.height,
      stylePrefs: dto.stylePrefs,
    },
  });

  await this.invalidateChildrenCache(userId);

  return child;
}
 // Not cached, so a write is always visible on the next read.
 async findAll(userId: number) {
  return this.prisma.child.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
}

  async findOne(
    userId: number,
    childId: number,
  ) {
    const child =
      await this.prisma.child.findFirst({
        where: {
          id: childId,
          userId,
        },
      });

    if (!child) {
      throw new NotFoundException(
        'Child not found',
      );
    }

    return child;
  }

 async update(
  userId: number,
  childId: number,
  dto: UpdateChildDto,
) {
  await this.findOne(userId, childId);

  const updatedChild = await this.prisma.child.update({
    where: {
      id: childId,
    },
    data: {
      ...(dto.name !== undefined && {
        name: dto.name,
      }),
      ...(dto.birthDate !== undefined && {
        birthDate: new Date(dto.birthDate),
      }),
      ...(dto.height !== undefined && {
        height: dto.height,
      }),
      ...(dto.stylePrefs !== undefined && {
        stylePrefs: dto.stylePrefs,
      }),
    },
  });

  await this.invalidateChildrenCache(userId);

  return updatedChild;
}
  async remove(userId: number, childId: number) {
  await this.findOne(userId, childId);

  await this.prisma.child.delete({
    where: {
      id: childId,
    },
  });

  await this.invalidateChildrenCache(userId);

  return {
    message: 'Child deleted successfully',
  };
}
}