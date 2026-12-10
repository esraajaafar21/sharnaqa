import { describe, it, expect } from 'vitest';

import {
  buildCatalogOrderBy,
  buildCatalogWhere,
  priceFieldFor,
  toFacetValues,
} from '../src/modules/catalog/catalog-filters.js';

const today = new Date('2026-12-10T00:00:00.000Z');

describe('buildCatalogWhere', () => {
  it('defaults to buy mode: AVAILABLE, salePrice > 0, no open rental', () => {
    const where = buildCatalogWhere({}, today);

    expect(where.status).toBe('AVAILABLE');
    expect(where.salePrice).toEqual({ gt: 0 });
    expect(where.rentPrice).toBeUndefined();
    expect(where.rentals).toEqual({
      none: {
        status: { in: ['PENDING', 'ACTIVE', 'OVERDUE'] },
        OR: [{ endDate: { gte: today } }, { status: 'OVERDUE' }],
      },
    });
  });

  it('filters rent mode on rentPrice and does not hide booked items', () => {
    const where = buildCatalogWhere(
      { mode: 'rent', minPrice: 1000, maxPrice: 5000 },
      today,
    );

    expect(where.rentPrice).toEqual({ gt: 0, gte: 1000, lte: 5000 });
    expect(where.salePrice).toBeUndefined();
    expect(where.rentals).toBeUndefined();
  });

  it('applies price bounds to salePrice in buy mode', () => {
    const where = buildCatalogWhere({ minPrice: 0, maxPrice: 20000 }, today);

    expect(where.salePrice).toEqual({ gt: 0, gte: 0, lte: 20000 });
  });

  it('adds exact-match filters only when given', () => {
    const where = buildCatalogWhere(
      {
        category: 'girls',
        size: 'SIZE_4Y',
        condition: 'LIKE_NEW',
        color: 'pink',
      },
      today,
    );

    expect(where).toMatchObject({
      category: 'girls',
      size: 'SIZE_4Y',
      condition: 'LIKE_NEW',
      color: 'pink',
    });
    expect(buildCatalogWhere({}, today)).not.toHaveProperty('category');
  });

  it('searches name, brand and description case-insensitively', () => {
    const where = buildCatalogWhere({ search: '  فستان ' }, today);

    expect(where.OR).toEqual([
      { name: { contains: 'فستان', mode: 'insensitive' } },
      { brand: { contains: 'فستان', mode: 'insensitive' } },
      { description: { contains: 'فستان', mode: 'insensitive' } },
    ]);
  });

  it('ignores a blank search', () => {
    expect(buildCatalogWhere({ search: '   ' }, today)).not.toHaveProperty(
      'OR',
    );
  });
});

describe('buildCatalogOrderBy', () => {
  it('sorts newest first by default', () => {
    expect(buildCatalogOrderBy({})).toEqual([
      { createdAt: 'desc' },
      { id: 'desc' },
    ]);
  });

  it('sorts on the price of the current mode', () => {
    expect(buildCatalogOrderBy({ sort: 'price_asc' })).toEqual([
      { salePrice: 'asc' },
      { id: 'desc' },
    ]);
    expect(buildCatalogOrderBy({ sort: 'price_desc', mode: 'rent' })).toEqual(
      [{ rentPrice: 'desc' }, { id: 'desc' }],
    );
  });

  it('maps modes to price fields', () => {
    expect(priceFieldFor('buy')).toBe('salePrice');
    expect(priceFieldFor('rent')).toBe('rentPrice');
    expect(priceFieldFor()).toBe('salePrice');
  });
});

describe('toFacetValues', () => {
  it('drops empty values and sorts by the given order', () => {
    expect(
      toFacetValues(
        [
          { value: 'SIZE_4Y', count: 2 },
          { value: null, count: 9 },
          { value: 'SIZE_2Y', count: 1 },
          { value: '', count: 3 },
        ],
        ['SIZE_2Y', 'SIZE_3Y', 'SIZE_4Y'],
      ),
    ).toEqual([
      { value: 'SIZE_2Y', count: 1 },
      { value: 'SIZE_4Y', count: 2 },
    ]);
  });

  it('sorts by count when no order is given', () => {
    expect(
      toFacetValues([
        { value: 'B', count: 1 },
        { value: 'A', count: 4 },
        { value: 'C', count: 4 },
      ]),
    ).toEqual([
      { value: 'A', count: 4 },
      { value: 'C', count: 4 },
      { value: 'B', count: 1 },
    ]);
  });
});
