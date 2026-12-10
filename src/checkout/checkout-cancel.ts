import { CartItemType } from '../generated/prisma/enums.js';

export type RestorableCheckout = {
  purchases: Array<{ clothingItemId: number }>;
  rentals: Array<{
    clothingItemId: number;
    startDate: Date;
    endDate: Date;
  }>;
  subscriptions: Array<{ planId: number; childId: number }>;
};

export type ExistingCartItem = {
  type: CartItemType;
  clothingItemId: number | null;
  childId: number | null;
};

export type RestoredCartItem =
  | { type: 'PURCHASE'; clothingItemId: number }
  | {
      type: 'RENTAL';
      clothingItemId: number;
      startDate: Date;
      endDate: Date;
    }
  | { type: 'SUBSCRIPTION'; planId: number; childId: number };

// Checkout creation empties the cart. A cancelled checkout puts its
// lines back, skipping any clothing item or child the cart already has,
// since the cart allows each of them once.
export function cartItemsToRestore(
  checkout: RestorableCheckout,
  existing: ExistingCartItem[],
): RestoredCartItem[] {
  const clothingIds = new Set(
    existing
      .map((item) => item.clothingItemId)
      .filter((id): id is number => id !== null),
  );
  const childIds = new Set(
    existing
      .filter((item) => item.type === CartItemType.SUBSCRIPTION)
      .map((item) => item.childId)
      .filter((id): id is number => id !== null),
  );

  const restored: RestoredCartItem[] = [];

  for (const purchase of checkout.purchases) {
    if (clothingIds.has(purchase.clothingItemId)) continue;
    clothingIds.add(purchase.clothingItemId);
    restored.push({
      type: CartItemType.PURCHASE,
      clothingItemId: purchase.clothingItemId,
    });
  }

  for (const rental of checkout.rentals) {
    if (clothingIds.has(rental.clothingItemId)) continue;
    clothingIds.add(rental.clothingItemId);
    restored.push({
      type: CartItemType.RENTAL,
      clothingItemId: rental.clothingItemId,
      startDate: rental.startDate,
      endDate: rental.endDate,
    });
  }

  for (const subscription of checkout.subscriptions) {
    if (childIds.has(subscription.childId)) continue;
    childIds.add(subscription.childId);
    restored.push({
      type: CartItemType.SUBSCRIPTION,
      planId: subscription.planId,
      childId: subscription.childId,
    });
  }

  return restored;
}
