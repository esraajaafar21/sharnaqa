import type { Prisma } from '../generated/prisma/client.js';

// Where a box goes. The checkout that paid for the subscription keeps
// the delivery details of the first box. A box whose checkout has no
// address falls back to the parent's profile.
export type BoxDeliveryAddress = {
  source: 'checkout' | 'profile';
  recipientName: string | null;
  deliveryPhone: string | null;
  governorate: string | null;
  area: string | null;
  detailedAddress: string | null;
  preferredDeliveryTime: string | null;
  deliveryAreaId: number | null;
};

type CheckoutDelivery = {
  recipientName: string | null;
  deliveryPhone: string | null;
  governorate: string | null;
  area: string | null;
  detailedAddress: string | null;
  preferredDeliveryTime: string | null;
  deliveryAreaId: number | null;
};

type ProfileContact = {
  name: string;
  phone: string;
  address: string | null;
};

export type DeliverySubscription = {
  checkout: CheckoutDelivery | null;
  user: ProfileContact;
};

// Select this under `subscription` to read the box address. The user
// fields are listed one by one, so the password hash is never loaded.
// Callers remove `checkout` and `user` again before they answer, so the
// box keeps its old shape plus `deliveryAddress`.
export const DELIVERY_SUBSCRIPTION_SELECT = {
  checkout: {
    select: {
      recipientName: true,
      deliveryPhone: true,
      governorate: true,
      area: true,
      detailedAddress: true,
      preferredDeliveryTime: true,
      deliveryAreaId: true,
    },
  },
  user: {
    select: {
      name: true,
      phone: true,
      address: true,
    },
  },
} satisfies Prisma.SubscriptionSelect;

// The checkout address wins when it names a place (a delivery area or a
// detailed address). Name and phone fall back to the profile one by one,
// so a courier always has someone to call.
export function boxDeliveryAddress(
  subscription: DeliverySubscription,
): BoxDeliveryAddress {
  const { checkout, user } = subscription;
  const fromCheckout =
    checkout !== null &&
    (checkout.detailedAddress !== null || checkout.deliveryAreaId !== null);

  if (!fromCheckout) {
    return {
      source: 'profile',
      recipientName: checkout?.recipientName ?? user.name,
      deliveryPhone: checkout?.deliveryPhone ?? user.phone,
      governorate: null,
      area: null,
      detailedAddress: user.address,
      preferredDeliveryTime: checkout?.preferredDeliveryTime ?? null,
      deliveryAreaId: null,
    };
  }

  return {
    source: 'checkout',
    recipientName: checkout.recipientName ?? user.name,
    deliveryPhone: checkout.deliveryPhone ?? user.phone,
    governorate: checkout.governorate,
    area: checkout.area,
    detailedAddress: checkout.detailedAddress,
    preferredDeliveryTime: checkout.preferredDeliveryTime,
    deliveryAreaId: checkout.deliveryAreaId,
  };
}
