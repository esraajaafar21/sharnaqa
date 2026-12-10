import { ConflictException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import {
  CheckoutStatus,
  SubscriptionStatus,
} from '../generated/prisma/enums.js';

type Db = Prisma.TransactionClient;

// A child can hold only one subscription in these states.
export const OPEN_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.PENDING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAUSED,
];

export const CHILD_HAS_SUBSCRIPTION =
  'This child already has an active subscription';
export const CHILD_SUBSCRIPTION_IN_CHECKOUT =
  'This child already has a subscription in your pending checkout';
// Same plan and child: keeps the "already in your cart" wording, which
// the frontend treats as "carry on to checkout".
export const CHILD_SUBSCRIPTION_IN_CART =
  'This subscription is already in your cart for this child';
// Another plan for the same child must NOT use that wording, or the
// frontend would check out the plan already in the cart.
export const CHILD_OTHER_PLAN_IN_CART =
  'Your cart already has another plan for this child';
export const CHILD_REPEATED_IN_CART =
  'Your cart has more than one subscription for the same child';

export type ChildSubscriptionRow = {
  status: SubscriptionStatus;
  checkoutId: number | null;
  checkout: {
    status: CheckoutStatus;
    expiresAt: Date;
  } | null;
};

// Returns why the child cannot get another subscription, or null.
// ACTIVE and PAUSED always block. A PENDING row blocks while its
// checkout is still open; a PENDING row of a dead checkout does not,
// because checkouts are only marked EXPIRED later by a sweep.
// `ownCheckoutId` skips the rows of the checkout being confirmed.
export function childSubscriptionConflict(
  rows: ChildSubscriptionRow[],
  now: Date,
  ownCheckoutId?: number,
): string | null {
  for (const row of rows) {
    if (
      row.status === SubscriptionStatus.ACTIVE ||
      row.status === SubscriptionStatus.PAUSED
    ) {
      return CHILD_HAS_SUBSCRIPTION;
    }
  }

  for (const row of rows) {
    if (row.status !== SubscriptionStatus.PENDING) {
      continue;
    }

    if (row.checkoutId === null) {
      return CHILD_HAS_SUBSCRIPTION;
    }

    if (row.checkoutId === ownCheckoutId) {
      continue;
    }

    if (
      row.checkout?.status === CheckoutStatus.PENDING &&
      row.checkout.expiresAt > now
    ) {
      return CHILD_SUBSCRIPTION_IN_CHECKOUT;
    }
  }

  return null;
}

// Returns the first child id that appears more than once, or null.
export function findRepeatedChild(
  childIds: number[],
): number | null {
  const seen = new Set<number>();

  for (const childId of childIds) {
    if (seen.has(childId)) {
      return childId;
    }

    seen.add(childId);
  }

  return null;
}

// Throws 409 when the child already has an open subscription.
export async function assertChildCanSubscribe(
  db: Db,
  childId: number,
  now: Date,
  ownCheckoutId?: number,
): Promise<void> {
  const rows = await db.subscription.findMany({
    where: {
      childId,
      status: { in: OPEN_SUBSCRIPTION_STATUSES },
    },
    select: {
      status: true,
      checkoutId: true,
      checkout: {
        select: {
          status: true,
          expiresAt: true,
        },
      },
    },
  });

  const conflict = childSubscriptionConflict(
    rows,
    now,
    ownCheckoutId,
  );

  if (conflict) {
    throw new ConflictException(conflict);
  }
}
