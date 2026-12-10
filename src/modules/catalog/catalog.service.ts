
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreatePlanDto, UpdatePlanDto } from './dto/plan.dto.js';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { PrismaService } from '../../prisma/prismaService.js';
import { Prisma } from '../../generated/prisma/client.js';
import { paginationMeta } from '../../common/utils/pagination.js';
import { today } from '../../common/utils/dates.js';
import { BrowseItemsDto } from '../clothing-item/dto/browse-items.dto.js';
import type { PaginationDto } from '../../common/dto/pagination.dto.js';
import {
  buildCatalogOrderBy,
  buildCatalogWhere,
  toFacetValues,
} from './catalog-filters.js';
import { CATALOG_ITEM_SELECT } from './catalog-item.select.js';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_COLORS,
  CLOTHING_CONDITIONS,
  CLOTHING_SIZES,
} from '../../common/constants/catalog.js';
import type { CatalogMode } from '../../common/constants/catalog.js';
import { findBlockingRentals } from '../rentals/rental-availability.js';
import {
  addDays,
  AVAILABILITY_WINDOW_DAYS,
} from '../rentals/rental-rules.js';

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

  // Admin: every plan, including inactive ones
  async listAllPlans(query: PaginationDto) {
    const { page, limit } = query;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.subscriptionPlan.findMany({
        orderBy: [{ isActive: 'desc' }, { monthlyPrice: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.subscriptionPlan.count(),
    ]);

    return { data, meta: paginationMeta(total, page, limit) };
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

  // Browse available clothing items (buy or rent mode)
  async browseItems(query: BrowseItemsDto) {
    const { page, limit } = query;

    const where = buildCatalogWhere(query, today());

    const [data, total] = await this.prisma.$transaction([
      this.prisma.clothingItem.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: buildCatalogOrderBy(query),
        select: CATALOG_ITEM_SELECT,
      }),

      this.prisma.clothingItem.count({ where }),
    ]);

    return {
      data,
      meta: paginationMeta(total, page, limit),
    };
  }

  // One item of any status, so the UI can show "unavailable"
  async getItem(id: number) {
    const item = await this.prisma.clothingItem.findUnique({
      where: { id },
      select: CATALOG_ITEM_SELECT,
    });

    if (!item) {
      throw new NotFoundException('Clothing item not found');
    }

    return item;
  }

  // Booked date ranges for the rent calendar (next 90 days)
  async getAvailability(id: number) {
    const item = await this.prisma.clothingItem.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!item) {
      throw new NotFoundException('Clothing item not found');
    }

    const from = today();
    const to = addDays(from, AVAILABILITY_WINDOW_DAYS);

    const rentals = await findBlockingRentals(
      this.prisma,
      id,
      from,
      to,
      from,
    );

    return {
      booked: rentals.map((rental) => ({
        startDate: rental.startDate,
        endDate: rental.endDate,
      })),
    };
  }

  // Filter values with counts, over AVAILABLE items of the mode
  async getFacets(mode: CatalogMode = 'buy') {
    const where = buildCatalogWhere({ mode }, today());

    const [categories, sizes, conditions, colors, brands, prices] =
      await Promise.all([
        this.prisma.clothingItem.groupBy({
          by: ['category'],
          where,
          _count: { _all: true },
        }),
        this.prisma.clothingItem.groupBy({
          by: ['size'],
          where,
          _count: { _all: true },
        }),
        this.prisma.clothingItem.groupBy({
          by: ['condition'],
          where,
          _count: { _all: true },
        }),
        this.prisma.clothingItem.groupBy({
          by: ['color'],
          where,
          _count: { _all: true },
        }),
        this.prisma.clothingItem.groupBy({
          by: ['brand'],
          where,
          _count: { _all: true },
        }),
        this.prisma.clothingItem.aggregate({
          where,
          _min: { salePrice: true, rentPrice: true },
          _max: { salePrice: true, rentPrice: true },
        }),
      ]);

    const min =
      mode === 'rent' ? prices._min.rentPrice : prices._min.salePrice;
    const max =
      mode === 'rent' ? prices._max.rentPrice : prices._max.salePrice;

    return {
      categories: toFacetValues(
        categories.map((row) => ({
          value: row.category,
          count: row._count._all,
        })),
        CLOTHING_CATEGORIES,
      ),
      sizes: toFacetValues(
        sizes.map((row) => ({ value: row.size, count: row._count._all })),
        CLOTHING_SIZES,
      ),
      conditions: toFacetValues(
        conditions.map((row) => ({
          value: row.condition,
          count: row._count._all,
        })),
        CLOTHING_CONDITIONS,
      ),
      colors: toFacetValues(
        colors.map((row) => ({ value: row.color, count: row._count._all })),
        CLOTHING_COLORS,
      ),
      brands: toFacetValues(
        brands.map((row) => ({ value: row.brand, count: row._count._all })),
      ),
      priceRange: {
        min: min === null ? 0 : Number(min),
        max: max === null ? 0 : Number(max),
      },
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
