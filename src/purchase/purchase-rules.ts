import type { TransitionMap } from '../common/utils/transitions.js';

export type PurchaseStatusValue =
  | 'PENDING'
  | 'PAID'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

// PENDING -> PAID happens in checkout confirm. The admin moves a paid
// purchase on from there. CANCELLED refunds the wallet.
export const PURCHASE_TRANSITIONS: TransitionMap<PurchaseStatusValue> = {
  PENDING: ['PAID', 'CANCELLED'],
  PAID: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

export const ADMIN_PURCHASE_STATUSES = [
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;

export type AdminPurchaseStatus = (typeof ADMIN_PURCHASE_STATUSES)[number];

// Shipment status for a checkout, from the statuses of its purchases.
// Returns null when nothing has shipped yet.
export function shipmentStatusFor(
  statuses: PurchaseStatusValue[],
): 'SHIPPED' | 'DELIVERED' | null {
  const open = statuses.filter((status) => status !== 'CANCELLED');

  if (open.length === 0) {
    return null;
  }

  if (open.every((status) => status === 'DELIVERED')) {
    return 'DELIVERED';
  }

  if (open.every((status) => status === 'SHIPPED' || status === 'DELIVERED')) {
    return 'SHIPPED';
  }

  return null;
}
