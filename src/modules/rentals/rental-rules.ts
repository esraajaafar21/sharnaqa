import type { TransitionMap } from '../../common/utils/transitions.js';

export type RentalStatusValue =
  | 'PENDING'
  | 'ACTIVE'
  | 'RETURNED'
  | 'OVERDUE'
  | 'CANCELLED';

// PENDING = booked, ACTIVE = with the customer, OVERDUE = late return.
export const RENTAL_TRANSITIONS: TransitionMap<RentalStatusValue> = {
  PENDING: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['RETURNED', 'OVERDUE'],
  OVERDUE: ['RETURNED'],
  RETURNED: [],
  CANCELLED: [],
};

// Rentals in these statuses occupy the item for their dates.
export const BLOCKING_RENTAL_STATUSES: RentalStatusValue[] = [
  'PENDING',
  'ACTIVE',
  'OVERDUE',
];

export const MAX_RENTAL_DAYS = 14;
export const AVAILABILITY_WINDOW_DAYS = 90;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function toUtcDay(value: Date): Date {
  return new Date(
    Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
    ),
  );
}

export function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * DAY_IN_MS);
}

// Both ends are included: 15th to 15th is one day.
export function countRentalDays(startDate: Date, endDate: Date): number {
  return (
    Math.round(
      (toUtcDay(endDate).getTime() - toUtcDay(startDate).getTime()) /
        DAY_IN_MS,
    ) + 1
  );
}

// Inclusive overlap of two day ranges.
export function rangesOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

// An overdue item stays out until it comes back, so its booked range
// runs at least until today.
export function effectiveEndDate(
  status: RentalStatusValue,
  endDate: Date,
  today: Date,
): Date {
  return status === 'OVERDUE' && endDate < today ? today : endDate;
}

// Returns an error message, or null when the dates are valid.
export function validateRentalDates(
  startDate: Date,
  endDate: Date,
  today: Date,
): string | null {
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime())
  ) {
    return 'Invalid rental dates';
  }

  if (startDate < today) {
    return 'Rental start date cannot be in the past';
  }

  if (endDate < startDate) {
    return 'Rental end date must be after or equal to start date';
  }

  if (countRentalDays(startDate, endDate) > MAX_RENTAL_DAYS) {
    return `Rental period cannot exceed ${MAX_RENTAL_DAYS} days`;
  }

  return null;
}
