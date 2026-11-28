import { CALLBACK_TRANSITIONS, CallbackState } from '@localcrew/shared-constants';

export function assertCallbackTransition(from: string, to: string): void {
  const allowed = CALLBACK_TRANSITIONS[from as CallbackState] ?? [];
  if (!allowed.includes(to as CallbackState)) {
    const error = new Error(`Illegal callback transition from '${from}' to '${to}'`);
    (error as Error & { code: string }).code = 'INVALID_CALLBACK_TRANSITION';
    throw error;
  }
}

export { CALLBACK_TRANSITIONS };
export type { CallbackState };
