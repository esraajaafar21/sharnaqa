import type { TransitionMap } from '../common/utils/transitions.js';

export type ExchangeStatusValue =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED';

export const EXCHANGE_TRANSITIONS: TransitionMap<ExchangeStatusValue> = {
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['COMPLETED'],
  REJECTED: [],
  COMPLETED: [],
};
