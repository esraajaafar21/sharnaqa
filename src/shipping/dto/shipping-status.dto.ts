import type {
  BoxStatus,
  PickupRequestStatus,
} from '../../generated/prisma/enums.js';
import type { BoxDeliveryAddress } from '../../boxes/box-delivery-address.js';

export class ShippingStatusDto {
  boxId: number;
  status: BoxStatus;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  returnedAt: Date | null;
  // The profile address, kept for older clients.
  address: string | null;
  deliveryAddress: BoxDeliveryAddress;

  pickupRequest: {
    status: PickupRequestStatus;
    scheduledAt: Date | null;
  } | null;
}