import { describe, it, expect } from 'vitest';

import { pickupToComplete } from '../src/shipping/box-return.js';

describe('pickupToComplete', () => {
  it('completes the scheduled request', () => {
    expect(
      pickupToComplete([
        { id: 3, status: 'PENDING' },
        { id: 2, status: 'SCHEDULED' },
      ]),
    ).toEqual({ requestId: 2 });
  });

  it('completes a pending request when none is scheduled', () => {
    expect(pickupToComplete([{ id: 4, status: 'PENDING' }])).toEqual({
      requestId: 4,
    });
  });

  it('records a new pickup when the box came back by hand', () => {
    expect(pickupToComplete([])).toEqual({ create: true });
  });
});
