/**
 * Callback_Request lifecycle (Req 9 / Task 92.1).
 * Stored statuses use SCREAMING_SNAKE to match `callback_requests.status`.
 */
export type CallbackState =
  | 'CALLBACK_REQUESTED'
  | 'ACKNOWLEDGED'
  | 'ATTEMPTED'
  | 'REACHED'
  | 'UNREACHABLE'
  | 'CLOSED';

export type CallbackTransitionMap = Record<CallbackState, readonly CallbackState[]>;

export const CALLBACK_TRANSITIONS: CallbackTransitionMap = {
  CALLBACK_REQUESTED: ['ACKNOWLEDGED', 'ATTEMPTED', 'UNREACHABLE', 'CLOSED'],
  ACKNOWLEDGED: ['ATTEMPTED', 'REACHED', 'UNREACHABLE', 'CLOSED'],
  ATTEMPTED: ['ATTEMPTED', 'REACHED', 'UNREACHABLE', 'CLOSED'],
  REACHED: ['CLOSED'],
  UNREACHABLE: ['ATTEMPTED', 'CLOSED'],
  CLOSED: [],
};
