import { describe, it, expect } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateTradeInDto } from '../src/modules/trade-in/dto/create-trade-in.dto.js';
import { ApproveTradeInDto } from '../src/modules/trade-in/dto/approve-trade-in.dto.js';
import { approvedItemDetails } from '../src/modules/trade-in/trade-in-rules.js';

const base = {
  description: 'Summer dress, worn twice',
  size: 'SIZE_4Y',
  condition: 'LIKE_NEW',
};

async function check(body: Record<string, unknown>) {
  const dto = plainToInstance(CreateTradeInDto, body);
  const errors = await validate(dto, { whitelist: true });
  return { dto, fields: errors.map((error) => error.property) };
}

describe('CreateTradeInDto', () => {
  it('accepts brand, category and colour', async () => {
    const { dto, fields } = await check({
      ...base,
      brand: ' Zara Kids ',
      category: 'girls',
      color: 'pink',
    });

    expect(fields).toEqual([]);
    expect(dto).toMatchObject({
      brand: 'Zara Kids',
      category: 'girls',
      color: 'pink',
    });
  });

  it('treats empty multipart fields as not sent', async () => {
    const { dto, fields } = await check({
      ...base,
      brand: '',
      category: '',
      color: '  ',
    });

    expect(fields).toEqual([]);
    expect(dto.brand).toBeUndefined();
    expect(dto.category).toBeUndefined();
    expect(dto.color).toBeUndefined();
  });

  it('still works without the new fields', async () => {
    expect((await check(base)).fields).toEqual([]);
  });

  it('rejects an unknown category or colour and a long brand', async () => {
    const { fields } = await check({
      ...base,
      brand: 'x'.repeat(101),
      category: 'adults',
      color: 'purple',
    });

    expect(fields.sort()).toEqual(['brand', 'category', 'color']);
  });
});

describe('ApproveTradeInDto', () => {
  const approve = {
    name: 'Summer dress',
    salePrice: 50000,
    rentPrice: 5000,
    creditValue: 20000,
  };

  it('allows the category and colour to be left out', async () => {
    const errors = await validate(plainToInstance(ApproveTradeInDto, approve));
    expect(errors).toEqual([]);
  });

  it('still checks a category or colour that is sent', async () => {
    const errors = await validate(
      plainToInstance(ApproveTradeInDto, {
        ...approve,
        category: 'adults',
        color: 'purple',
      }),
    );
    expect(errors.map((error) => error.property).sort()).toEqual([
      'category',
      'color',
    ]);
  });
});

describe('approvedItemDetails', () => {
  const tradeIn = { brand: 'Zara Kids', category: 'girls', color: 'pink' };

  it('uses the trade-in values when the admin leaves them out', () => {
    expect(approvedItemDetails(tradeIn, {})).toEqual({
      brand: 'Zara Kids',
      category: 'girls',
      color: 'pink',
    });
  });

  it('lets the admin choice win', () => {
    expect(
      approvedItemDetails(tradeIn, { category: 'occasion', color: 'white' }),
    ).toEqual({ brand: 'Zara Kids', category: 'occasion', color: 'white' });
  });

  it('needs a category when the trade-in has none', () => {
    const old = { brand: null, category: null, color: null };

    expect(() => approvedItemDetails(old, {})).toThrow(BadRequestException);
    expect(approvedItemDetails(old, { category: 'boys' })).toEqual({
      brand: null,
      category: 'boys',
      color: null,
    });
  });
});
