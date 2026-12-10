import { describe, it, expect } from 'vitest';

import {
  monthRange,
  parseBoxId,
} from '../src/shipping/box-filters.js';
import { canTransition } from '../src/common/utils/transitions.js';
import { EXCHANGE_TRANSITIONS } from '../src/exchanges/exchange-rules.js';

describe('parseBoxId', () => {
  it.each([
    ['1042', 1042],
    ['#1042', 1042],
    ['SH-1042', 1042],
    ['#SH-1042', 1042],
    [' #sh1042 ', 1042],
  ])('reads %s as box %i', (search, id) => {
    expect(parseBoxId(search)).toBe(id);
  });

  it.each(['رنا', 'سلمى 2', '', 'SH-'])('ignores "%s"', (search) => {
    expect(parseBoxId(search)).toBeNull();
  });
});

describe('monthRange', () => {
  it('covers one calendar month in UTC', () => {
    expect(monthRange('2026-12')).toEqual({
      gte: new Date('2026-12-01T00:00:00.000Z'),
      lt: new Date('2027-01-01T00:00:00.000Z'),
    });
  });
});

describe('exchange status transitions', () => {
  it('allows the admin flow', () => {
    expect(canTransition(EXCHANGE_TRANSITIONS, 'PENDING', 'APPROVED')).toBe(
      true,
    );
    expect(canTransition(EXCHANGE_TRANSITIONS, 'PENDING', 'REJECTED')).toBe(
      true,
    );
    expect(canTransition(EXCHANGE_TRANSITIONS, 'APPROVED', 'COMPLETED')).toBe(
      true,
    );
  });

  it('rejects skipping or reversing steps', () => {
    expect(canTransition(EXCHANGE_TRANSITIONS, 'PENDING', 'COMPLETED')).toBe(
      false,
    );
    expect(canTransition(EXCHANGE_TRANSITIONS, 'REJECTED', 'APPROVED')).toBe(
      false,
    );
    expect(canTransition(EXCHANGE_TRANSITIONS, 'COMPLETED', 'APPROVED')).toBe(
      false,
    );
  });
});
