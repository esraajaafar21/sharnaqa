import { PickupRequestStatus } from '../generated/prisma/enums.js';

export type OpenPickupRequest = {
  id: number;
  status: PickupRequestStatus;
};

// Which pickup request a box return completes. A SCHEDULED request wins
// over a PENDING one. With no open request the box came back by hand,
// and the return records a completed pickup itself.
export function pickupToComplete(
  requests: OpenPickupRequest[],
): { requestId: number } | { create: true } {
  const scheduled = requests.find(
    (request) => request.status === PickupRequestStatus.SCHEDULED,
  );
  const pending = requests.find(
    (request) => request.status === PickupRequestStatus.PENDING,
  );
  const chosen = scheduled ?? pending;

  return chosen ? { requestId: chosen.id } : { create: true };
}
