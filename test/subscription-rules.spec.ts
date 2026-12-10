import { describe, it, expect, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';

import type { Prisma } from '../src/generated/prisma/client.js';
import {
  assertChildCanSubscribe,
  CHILD_HAS_SUBSCRIPTION,
  CHILD_OTHER_PLAN_IN_CART,
  CHILD_SUBSCRIPTION_IN_CART,
  CHILD_SUBSCRIPTION_IN_CHECKOUT,
  childSubscriptionConflict,
  findRepeatedChild,
  type ChildSubscriptionRow,
} from '../src/subscriptions/subscription-rules.js';

const now = new Date('2026-12-10T10:00:00.000Z');
const later = new Date('2026-12-10T11:00:00.000Z');
const earlier = new Date('2026-12-10T09:00:00.000Z');

const row = (
  status: ChildSubscriptionRow['status'],
  checkoutId: number | null = null,
  checkout: ChildSubscriptionRow['checkout'] = null,
): ChildSubscriptionRow => ({ status, checkoutId, checkout });

describe('childSubscriptionConflict', () => {
  it('allows a child with no open subscription', () => {
    expect(childSubscriptionConflict([], now)).toBeNull();
  });

  it.each(['ACTIVE', 'PAUSED'] as const)('blocks an %s subscription', (status) => {
    expect(childSubscriptionConflict([row(status, 1)], now)).toBe(
      CHILD_HAS_SUBSCRIPTION,
    );
  });

  it('blocks a PENDING subscription of an open checkout', () => {
    const rows = [row('PENDING', 7, { status: 'PENDING', expiresAt: later })];

    expect(childSubscriptionConflict(rows, now)).toBe(
      CHILD_SUBSCRIPTION_IN_CHECKOUT,
    );
  });

  it('ignores a PENDING subscription whose checkout deadline passed', () => {
    const rows = [row('PENDING', 7, { status: 'PENDING', expiresAt: earlier })];

    expect(childSubscriptionConflict(rows, now)).toBeNull();
  });

  it.each(['EXPIRED', 'CANCELLED'] as const)(
    'ignores a PENDING subscription of a %s checkout',
    (status) => {
      const rows = [row('PENDING', 7, { status, expiresAt: later })];

      expect(childSubscriptionConflict(rows, now)).toBeNull();
    },
  );

  it('blocks a PENDING subscription without a checkout', () => {
    expect(childSubscriptionConflict([row('PENDING')], now)).toBe(
      CHILD_HAS_SUBSCRIPTION,
    );
  });

  it('skips the rows of the checkout being confirmed', () => {
    const rows = [row('PENDING', 7, { status: 'PENDING', expiresAt: later })];

    expect(childSubscriptionConflict(rows, now, 7)).toBeNull();
  });

  it('still blocks an ACTIVE subscription while confirming', () => {
    const rows = [
      row('PENDING', 7, { status: 'PENDING', expiresAt: later }),
      row('ACTIVE', 3, { status: 'PAID', expiresAt: earlier }),
    ];

    expect(childSubscriptionConflict(rows, now, 7)).toBe(
      CHILD_HAS_SUBSCRIPTION,
    );
  });
});

describe('findRepeatedChild', () => {
  it('returns null when every child is different', () => {
    expect(findRepeatedChild([1, 2, 3])).toBeNull();
  });

  it('returns the repeated child', () => {
    expect(findRepeatedChild([4, 5, 4])).toBe(4);
  });
});

describe('assertChildCanSubscribe', () => {
  const dbWith = (rows: ChildSubscriptionRow[]) => {
    const findMany = vi.fn().mockResolvedValue(rows);
    const db = {
      subscription: { findMany },
    } as unknown as Prisma.TransactionClient;

    return { db, findMany };
  };

  it('queries only open subscriptions of the child', async () => {
    const { db, findMany } = dbWith([]);

    await assertChildCanSubscribe(db, 9, now);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          childId: 9,
          status: { in: ['PENDING', 'ACTIVE', 'PAUSED'] },
        },
      }),
    );
  });

  it('throws 409 when the child already has an active subscription', async () => {
    const { db } = dbWith([row('ACTIVE', 1)]);

    const result = assertChildCanSubscribe(db, 9, now);

    await expect(result).rejects.toBeInstanceOf(ConflictException);
    await expect(result).rejects.toThrow(CHILD_HAS_SUBSCRIPTION);
  });

  it('lets a checkout confirm its own pending subscription', async () => {
    const { db } = dbWith([
      row('PENDING', 7, { status: 'PENDING', expiresAt: later }),
    ]);

    await expect(assertChildCanSubscribe(db, 9, now, 7)).resolves.toBeUndefined();
  });

  it('blocks confirm when another open checkout holds the child', async () => {
    const { db } = dbWith([
      row('PENDING', 7, { status: 'PENDING', expiresAt: later }),
      row('PENDING', 8, { status: 'PENDING', expiresAt: later }),
    ]);

    await expect(assertChildCanSubscribe(db, 9, now, 7)).rejects.toThrow(
      CHILD_SUBSCRIPTION_IN_CHECKOUT,
    );
  });
});

describe('cart messages', () => {
  // The frontend carries on to checkout when it sees "already in your cart".
  it('uses the carry-on wording only for the same plan', () => {
    expect(CHILD_SUBSCRIPTION_IN_CART).toMatch(/already in your cart/i);
    expect(CHILD_OTHER_PLAN_IN_CART).not.toMatch(/already in your cart/i);
  });
});