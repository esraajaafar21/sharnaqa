import { describe, it, expect } from 'vitest';

import { cartItemsToRestore } from '../src/checkout/checkout-cancel.js';

const start = new Date('2026-12-20T00:00:00.000Z');
const end = new Date('2026-12-22T00:00:00.000Z');

const checkout = {
  purchases: [{ clothingItemId: 1 }],
  rentals: [{ clothingItemId: 2, startDate: start, endDate: end }],
  subscriptions: [{ planId: 5, childId: 9 }],
};

describe('cartItemsToRestore', () => {
  it('puts every checkout line back into an empty cart', () => {
    expect(cartItemsToRestore(checkout, [])).toEqual([
      { type: 'PURCHASE', clothingItemId: 1 },
      { type: 'RENTAL', clothingItemId: 2, startDate: start, endDate: end },
      { type: 'SUBSCRIPTION', planId: 5, childId: 9 },
    ]);
  });

  it('skips clothing items and children the cart already has', () => {
    const existing = [
      { type: 'RENTAL' as const, clothingItemId: 1, childId: null },
      { type: 'SUBSCRIPTION' as const, clothingItemId: null, childId: 9 },
    ];

    expect(cartItemsToRestore(checkout, existing)).toEqual([
      { type: 'RENTAL', clothingItemId: 2, startDate: start, endDate: end },
    ]);
  });

  it('returns nothing for an empty checkout', () => {
    expect(
      cartItemsToRestore(
        { purchases: [], rentals: [], subscriptions: [] },
        [],
      ),
    ).toEqual([]);
  });
});
