import type { Prisma } from '../../generated/prisma/client.js';
import type {
  CatalogMode,
  CatalogSort,
} from '../../common/constants/catalog.js';
import { BLOCKING_RENTAL_STATUSES } from '../rentals/rental-rules.js';

export interface CatalogFilterInput {
  search?: string;
  category?: string;
  size?: string;
  condition?: string;
  color?: string;
  minPrice?: number;
  maxPrice?: number;
  mode?: CatalogMode;
  sort?: CatalogSort;
}

export type PriceField = 'salePrice' | 'rentPrice';

export function priceFieldFor(mode: CatalogMode = 'buy'): PriceField {
  return mode === 'rent' ? 'rentPrice' : 'salePrice';
}

// Public catalog filter: AVAILABLE items with a price for the mode.
// In buy mode an item that is booked for rental today or later is
// hidden, because selling it would break the booking.
export function buildCatalogWhere(
  input: CatalogFilterInput,
  today: Date,
): Prisma.ClothingItemWhereInput {
  const mode = input.mode ?? 'buy';
  const field = priceFieldFor(mode);

  const price: Prisma.DecimalFilter = { gt: 0 };

  if (input.minPrice !== undefined) {
    price.gte = input.minPrice;
  }

  if (input.maxPrice !== undefined) {
    price.lte = input.maxPrice;
  }

  const search = input.search?.trim();

  return {
    status: 'AVAILABLE',
    [field]: price,
    ...(input.category && { category: input.category }),
    ...(input.size && { size: input.size }),
    ...(input.condition && { condition: input.condition }),
    ...(input.color && { color: input.color }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { brand: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ],
    }),
    ...(mode === 'buy' && {
      rentals: {
        none: {
          status: { in: BLOCKING_RENTAL_STATUSES },
          OR: [{ endDate: { gte: today } }, { status: 'OVERDUE' }],
        },
      },
    }),
  };
}

export function buildCatalogOrderBy(
  input: CatalogFilterInput,
): Prisma.ClothingItemOrderByWithRelationInput[] {
  const field = priceFieldFor(input.mode);

  switch (input.sort) {
    case 'price_asc':
      return [{ [field]: 'asc' }, { id: 'desc' }];
    case 'price_desc':
      return [{ [field]: 'desc' }, { id: 'desc' }];
    default:
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}

export interface FacetValue {
  value: string;
  count: number;
}

// Turns groupBy rows into facet values. Empty values are dropped.
// With `order`, values follow that list; otherwise the most common
// values come first.
export function toFacetValues(
  rows: Array<{ value: string | null; count: number }>,
  order?: readonly string[],
): FacetValue[] {
  const values = rows
    .filter(
      (row): row is { value: string; count: number } =>
        typeof row.value === 'string' && row.value.trim() !== '',
    )
    .map((row) => ({ value: row.value, count: row.count }));

  if (order) {
    const rank = (value: string) => {
      const index = order.indexOf(value);
      return index === -1 ? order.length : index;
    };

    return values.sort(
      (a, b) => rank(a.value) - rank(b.value) || a.value.localeCompare(b.value),
    );
  }

  return values.sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value),
  );
}
