import type { CheckoutDto } from './dto/checkout.dto.js';

export type DeliveryDetails = {
  recipientName: string | null;
  deliveryPhone: string | null;
  detailedAddress: string | null;
  preferredDeliveryTime: string | null;
};

const clean = (value: string | undefined): string | null =>
  value?.trim() || null;

// The delivery text fields to store on a checkout. They are kept for
// every checkout that sends them, not only for purchases, so a
// subscription checkout keeps the address of its first box.
export function deliveryDetails(
  dto: CheckoutDto,
): DeliveryDetails {
  return {
    recipientName: clean(dto.recipientName),
    deliveryPhone: clean(dto.deliveryPhone),
    detailedAddress: clean(dto.detailedAddress),
    preferredDeliveryTime: clean(dto.preferredDeliveryTime),
  };
}

// Purchases are shipped, so they need a full address.
export function isPurchaseDeliveryComplete(
  dto: CheckoutDto,
  details: DeliveryDetails,
): boolean {
  return (
    dto.deliveryAreaId !== undefined &&
    details.recipientName !== null &&
    details.deliveryPhone !== null &&
    details.detailedAddress !== null
  );
}
