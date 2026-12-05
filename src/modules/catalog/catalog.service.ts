
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreatePlanDto, UpdatePlanDto } from './dto/plan.dto.js';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { PrismaService } from '../../prisma/prismaService.js';
import { ClothingStatus, Prisma } from '../../generated/prisma/client.js';
import { paginationMeta } from '../../common/utils/pagination.js';
import { BrowseItemsDto } from '../clothing-item/dto/browse-items.dto.js';

const PLANS_KEY = 'catalog:plans';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  // Get active plans
  async listPlans() {
    const cached = await this.cache.get<object[]>(PLANS_KEY);
    if (cached) return cached;

    const plans = await this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPrice: 'asc' },
    });

    await this.cache.set(PLANS_KEY, plans, 60_000);

    return plans;
  }

  // Create plan
  async createPlan(dto: CreatePlanDto) {
    try {
      const plan = await this.prisma.subscriptionPlan.create({
        data: dto,
      });

      await this.cache.del(PLANS_KEY);

      return plan;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Plan name already exists');
      }

      throw error;
    }
  }

  // Update plan
  async updatePlan(id: number, dto: UpdatePlanDto) {
    await this.getPlan(id);

    try {
      const plan = await this.prisma.subscriptionPlan.update({
        where: { id },
        data: dto,
      });

      await this.cache.del(PLANS_KEY);

      return plan;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Plan name already exists');
      }

      throw error;
    }
  }

  // Deactivate plan instead of deleting it
  async deactivatePlan(id: number) {
    await this.getPlan(id);

    await this.prisma.subscriptionPlan.update({
      where: { id },
      data: { isActive: false },
    });

    await this.cache.del(PLANS_KEY);

    return { message: 'Plan deactivated' };
  }

  // Browse available clothing items
  async browseItems(query: BrowseItemsDto) {
    const { page = 1, limit = 10, category, size, search } = query;

    const where: Prisma.ClothingItemWhereInput = {
      status: ClothingStatus.AVAILABLE,
      ...(category && { category }),
      ...(size && { size }),
      ...(search && {
        name: {
          contains: search,
          mode: 'insensitive',
        },
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.clothingItem.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          name: true,
          category: true,
          size: true,
          condition: true,
          salePrice: true,
          rentPrice: true,
        },
      }),

      this.prisma.clothingItem.count({ where }),
    ]);

    return {
      data,
      meta: paginationMeta(total, page, limit),
    };
  }

  private async getPlan(id: number) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id },
    });

    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    return plan;
  }
}
