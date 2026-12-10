import { describe, it, expect } from 'vitest';

import { boxDeliveryAddress } from '../src/boxes/box-delivery-address.js';

const user = {
  name: 'Rana',
  phone: '0911111111',
  address: 'Damascus - Mezzeh, profile street',
};

const emptyCheckout = {
  recipientName: null,
  deliveryPhone: null,
  governorate: null,
  area: null,
  detailedAddress: null,
  preferredDeliveryTime: null,
  deliveryAreaId: null,
};

describe('boxDeliveryAddress', () => {
  it('uses the checkout that paid for the subscription', () => {
    expect(
      boxDeliveryAddress({
        user,
        checkout: {
          recipientName: 'Grandma Huda',
          deliveryPhone: '0944444444',
          governorate: 'Damascus',
          area: 'Malki',
          detailedAddress: 'Building 4, floor 2',
          preferredDeliveryTime: 'Evening',
          deliveryAreaId: 2,
        },
      }),
    ).toEqual({
      source: 'checkout',
      recipientName: 'Grandma Huda',
      deliveryPhone: '0944444444',
      governorate: 'Damascus',
      area: 'Malki',
      detailedAddress: 'Building 4, floor 2',
      preferredDeliveryTime: 'Evening',
      deliveryAreaId: 2,
    });
  });

  it('fills a missing name and phone from the profile', () => {
    const address = boxDeliveryAddress({
      user,
      checkout: { ...emptyCheckout, deliveryAreaId: 2, area: 'Malki' },
    });

    expect(address.source).toBe('checkout');
    expect(address.recipientName).toBe('Rana');
    expect(address.deliveryPhone).toBe('0911111111');
    expect(address.detailedAddress).toBeNull();
  });

  it('falls back to the profile when the checkout has no address', () => {
    expect(
      boxDeliveryAddress({
        user,
        checkout: { ...emptyCheckout, preferredDeliveryTime: 'Morning' },
      }),
    ).toEqual({
      source: 'profile',
      recipientName: 'Rana',
      deliveryPhone: '0911111111',
      governorate: null,
      area: null,
      detailedAddress: 'Damascus - Mezzeh, profile street',
      preferredDeliveryTime: 'Morning',
      deliveryAreaId: null,
    });
  });

  it('falls back to the profile when there is no checkout', () => {
    expect(
      boxDeliveryAddress({ user: { ...user, address: null }, checkout: null }),
    ).toEqual({
      source: 'profile',
      recipientName: 'Rana',
      deliveryPhone: '0911111111',
      governorate: null,
      area: null,
      detailedAddress: null,
      preferredDeliveryTime: null,
      deliveryAreaId: null,
    });
  });
});
