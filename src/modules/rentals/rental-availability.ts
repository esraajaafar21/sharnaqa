import type { Prisma } from '../../generated/prisma/client.js';
import {
  BLOCKING_RENTAL_STATUSES,
  effectiveEndDate,
  rangesOverlap,
} from './rental-rules.js';

type Db = Prisma.TransactionClient;

// Rentals that occupy the item between `from` and `to` (inclusive).
// OVERDUE rentals block from their start date until today at least.
export async function findBlockingRentals(
  db: Db,
  clothingItemId: number,
  from: Date,
  to: Date,
  today: Date,
) {
  const rentals = await db.rental.findMany({
    where: {
      clothingItemId,
      status: { in: BLOCKING_RENTAL_STATUSES },
      startDate: { lte: to },
      OR: [{ endDate: { gte: from } }, { status: 'OVERDUE' }],
    },
    orderBy: { startDate: 'asc' },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      status: true,
    },
  });

  return rentals
    .map((rental) => ({
      ...rental,
      endDate: effectiveEndDate(rental.status, rental.endDate, today),
    }))
    .filter((rental) =>
      rangesOverlap(rental.startDate, rental.endDate, from, to),
    );
}

export async function hasRentalConflict(
  db: Db,
  clothingItemId: number,
  startDate: Date,
  endDate: Date,
  today: Date,
): Promise<boolean> {
  const rentals = await findBlockingRentals(
    db,
    clothingItemId,
    startDate,
    endDate,
    today,
  );

  return rentals.length > 0;
}

// True when the item is booked for today or any later day.
export async function hasOpenRental(
  db: Db,
  clothingItemId: number,
  today: Date,
): Promise<boolean> {
  const rental = await db.rental.findFirst({
    where: {
      clothingItemId,
      status: { in: BLOCKING_RENTAL_STATUSES },
      OR: [{ endDate: { gte: today } }, { status: 'OVERDUE' }],
    },
    select: { id: true },
  });

  return rental !== null;
}

// An unexpired purchase reservation held by a pending checkout.
export async function hasActiveHold(
  db: Db,
  clothingItemId: number,
  now: Date,
): Promise<boolean> {
  const hold = await db.inventoryHold.findFirst({
    where: {
      clothingItemId,
      status: 'ACTIVE',
      expiresAt: { gt: now },
    },
    select: { id: true },
  });

  return hold !== null;
}
