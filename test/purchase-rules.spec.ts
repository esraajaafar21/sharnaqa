import { describe, it, expect } from 'vitest';

import { canTransition } from '../src/common/utils/transitions.js';
import {
  PURCHASE_TRANSITIONS,
  shipmentStatusFor,
} from '../src/purchase/purchase-rules.js';

describe('purchase status transitions', () => {
  it.each([
    ['PAID', 'SHIPPED'],
    ['PAID', 'CANCELLED'],
    ['SHIPPED', 'DELIVERED'],
    ['SHIPPED', 'CANCELLED'],
  ] as const)('allows %s -> %s', (from, to) => {
    expect(canTransition(PURCHASE_TRANSITIONS, from, to)).toBe(true);
  });

  it.each([
    ['PAID', 'DELIVERED'],
    ['DELIVERED', 'CANCELLED'],
    ['CANCELLED', 'PAID'],
    ['DELIVERED', 'SHIPPED'],
  ] as const)('rejects %s -> %s', (from, to) => {
    expect(canTransition(PURCHASE_TRANSITIONS, from, to)).toBe(false);
  });
});

describe('shipmentStatusFor', () => {
  it('stays unchanged while something is still unshipped', () => {
    expect(shipmentStatusFor(['PAID', 'SHIPPED'])).toBeNull();
  });

  it('is SHIPPED once every open purchase has left', () => {
    expect(shipmentStatusFor(['SHIPPED', 'DELIVERED', 'CANCELLED'])).toBe(
      'SHIPPED',
    );
  });

  it('is DELIVERED when every open purchase arrived', () => {
    expect(shipmentStatusFor(['DELIVERED', 'CANCELLED'])).toBe('DELIVERED');
  });

  it('ignores a checkout whose purchases were all cancelled', () => {
    expect(shipmentStatusFor(['CANCELLED'])).toBeNull();
  });
});
