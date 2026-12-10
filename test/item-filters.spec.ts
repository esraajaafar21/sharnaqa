import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ItemQueryDto } from '../src/modules/clothing-item/dto/item-query.dto.js';
import { buildItemListWhere } from '../src/modules/clothing-item/item-filters.js';

const errorsFor = async (query: Record<string, unknown>) =>
  (await validate(plainToInstance(ItemQueryDto, query))).map(
    (error) => error.property,
  );

describe('ItemQueryDto condition', () => {
  it.each(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'])('accepts %s', async (condition) => {
    expect(await errorsFor({ condition })).toEqual([]);
  });

  it('rejects a value outside the condition enum', async () => {
    expect(await errorsFor({ condition: 'BROKEN' })).toEqual(['condition']);
  });
});

describe('buildItemListWhere', () => {
  it('filters on the exact condition', () => {
    expect(buildItemListWhere({ condition: 'LIKE_NEW' })).toEqual({
      condition: 'LIKE_NEW',
    });
  });

  it('combines condition with the other filters', () => {
    expect(
      buildItemListWhere({ status: 'AVAILABLE', condition: 'GOOD', search: 'zara' }),
    ).toEqual({
      status: 'AVAILABLE',
      condition: 'GOOD',
      OR: [
        { name: { contains: 'zara', mode: 'insensitive' } },
        { brand: { contains: 'zara', mode: 'insensitive' } },
      ],
    });
  });

  it('has no filter when nothing is sent', () => {
    expect(buildItemListWhere({})).toEqual({});
  });
});
