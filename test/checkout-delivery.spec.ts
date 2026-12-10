import { describe, it, expect } from 'vitest';

import {
  deliveryDetails,
  isPurchaseDeliveryComplete,
} from '../src/checkout/checkout-delivery.js';

describe('deliveryDetails', () => {
  it('keeps the trimmed fields the client sent', () => {
    expect(
      deliveryDetails({
        deliveryAreaId: 3,
        recipientName: ' Rana ',
        deliveryPhone: '0911111111',
        detailedAddress: ' Mezzeh, street 5 ',
        preferredDeliveryTime: 'Evening',
      }),
    ).toEqual({
      recipientName: 'Rana',
      deliveryPhone: '0911111111',
      detailedAddress: 'Mezzeh, street 5',
      preferredDeliveryTime: 'Evening',
    });
  });

  it('stores null for missing or blank fields', () => {
    expect(deliveryDetails({ preferredDeliveryTime: '   ' })).toEqual({
      recipientName: null,
      deliveryPhone: null,
      detailedAddress: null,
      preferredDeliveryTime: null,
    });
  });
});

describe('isPurchaseDeliveryComplete', () => {
  const full = {
    deliveryAreaId: 3,
    recipientName: 'Rana',
    deliveryPhone: '0911111111',
    detailedAddress: 'Mezzeh',
  };

  it('accepts a full address', () => {
    expect(isPurchaseDeliveryComplete(full, deliveryDetails(full))).toBe(true);
  });

  it('needs a delivery area', () => {
    const dto = { ...full, deliveryAreaId: undefined };

    expect(isPurchaseDeliveryComplete(dto, deliveryDetails(dto))).toBe(false);
  });

  it('rejects a blank detailed address', () => {
    const dto = { ...full, detailedAddress: '  ' };

    expect(isPurchaseDeliveryComplete(dto, deliveryDetails(dto))).toBe(false);
  });

  it('does not need a delivery time', () => {
    const dto = { ...full, preferredDeliveryTime: undefined };

    expect(isPurchaseDeliveryComplete(dto, deliveryDetails(dto))).toBe(true);
  });
});
