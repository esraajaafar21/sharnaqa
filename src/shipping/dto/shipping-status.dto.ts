import type {
  BoxStatus,
  PickupRequestStatus,
} from '../../generated/prisma/enums.js';

export class ShippingStatusDto {
  boxId: number;
  status: BoxStatus;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  returnedAt: Date | null;
  address: string | null;

  pickupRequest: {
    status: PickupRequestStatus;
    scheduledAt: Date | null;
  } | null;
}