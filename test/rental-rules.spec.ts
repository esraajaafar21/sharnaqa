import { describe, it, expect } from 'vitest';

import {
  canTransition,
  sourcesFor,
} from '../src/common/utils/transitions.js';
import {
  countRentalDays,
  effectiveEndDate,
  RENTAL_TRANSITIONS,
  rangesOverlap,
  validateRentalDates,
} from '../src/modules/rentals/rental-rules.js';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe('rental status transitions', () => {
  it.each([
    ['PENDING', 'ACTIVE'],
    ['PENDING', 'CANCELLED'],
    ['ACTIVE', 'RETURNED'],
    ['ACTIVE', 'OVERDUE'],
    ['OVERDUE', 'RETURNED'],
  ] as const)('allows %s -> %s', (from, to) => {
    expect(canTransition(RENTAL_TRANSITIONS, from, to)).toBe(true);
  });

  it.each([
    ['ACTIVE', 'CANCELLED'],
    ['RETURNED', 'ACTIVE'],
    ['CANCELLED', 'PENDING'],
    ['PENDING', 'RETURNED'],
    ['OVERDUE', 'ACTIVE'],
  ] as const)('rejects %s -> %s', (from, to) => {
    expect(canTransition(RENTAL_TRANSITIONS, from, to)).toBe(false);
  });

  it('lists the statuses each action starts from', () => {
    expect(sourcesFor(RENTAL_TRANSITIONS, 'ACTIVE')).toEqual(['PENDING']);
    expect(sourcesFor(RENTAL_TRANSITIONS, 'CANCELLED')).toEqual(['PENDING']);
    expect(sourcesFor(RENTAL_TRANSITIONS, 'RETURNED')).toEqual([
      'ACTIVE',
      'OVERDUE',
    ]);
    expect(sourcesFor(RENTAL_TRANSITIONS, 'OVERDUE')).toEqual(['ACTIVE']);
  });
});

describe('rental dates', () => {
  it('counts both ends of the range', () => {
    expect(countRentalDays(day('2026-12-15'), day('2026-12-15'))).toBe(1);
    expect(countRentalDays(day('2026-12-15'), day('2026-12-18'))).toBe(4);
  });

  it('detects inclusive overlaps', () => {
    const start = day('2026-12-15');
    const end = day('2026-12-18');

    expect(rangesOverlap(start, end, day('2026-12-18'), day('2026-12-20'))).toBe(
      true,
    );
    expect(rangesOverlap(start, end, day('2026-12-10'), day('2026-12-15'))).toBe(
      true,
    );
    expect(rangesOverlap(start, end, day('2026-12-19'), day('2026-12-20'))).toBe(
      false,
    );
    expect(rangesOverlap(start, end, day('2026-12-01'), day('2026-12-14'))).toBe(
      false,
    );
  });

  it('extends an overdue rental until today', () => {
    const today = day('2026-12-10');

    expect(effectiveEndDate('OVERDUE', day('2026-12-05'), today)).toEqual(
      today,
    );
    expect(effectiveEndDate('ACTIVE', day('2026-12-05'), today)).toEqual(
      day('2026-12-05'),
    );
  });

  it('validates rental dates', () => {
    const today = day('2026-12-10');

    expect(validateRentalDates(day('2026-12-10'), day('2026-12-12'), today)).toBe(
      null,
    );
    expect(
      validateRentalDates(day('2026-12-09'), day('2026-12-12'), today),
    ).toMatch(/past/);
    expect(
      validateRentalDates(day('2026-12-12'), day('2026-12-11'), today),
    ).toMatch(/after or equal/);
    expect(
      validateRentalDates(day('2026-12-10'), day('2026-12-24'), today),
    ).toMatch(/14 days/);
    expect(
      validateRentalDates(new Date('nope'), day('2026-12-12'), today),
    ).toBe('Invalid rental dates');
  });
});
