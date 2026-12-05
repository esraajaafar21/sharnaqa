
import type { BoxStatus } from '../../generated/prisma/enums.js';

export class ShippingStatusDto {
  boxId: number;
  status: BoxStatus;
  shippedAt: Date | null;
  returnedAt: Date | null;
  address: string | null;
}
