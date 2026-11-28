import { apiFetch } from '../../../shared/api/client';

export type DutyStatus = {
  onDuty: boolean;
  sessionId: string | null;
  startedAt: string | null;
  endedAt: string | null;
};

export class DutyApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'DutyApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | { message?: string } };
    if (typeof body.message === 'string') return body.message;
    if (body.message && typeof body.message === 'object' && body.message.message) {
      return body.message.message;
    }
  } catch {
    // ignore
  }
  return `Duty request failed (${response.status})`;
}

export async function fetchDutyStatus(): Promise<DutyStatus> {
  const response = await apiFetch('/partner/duty');
  if (!response.ok) {
    throw new DutyApiError(response.status, await readError(response));
  }
  return (await response.json()) as DutyStatus;
}

export async function updateDuty(onDuty: boolean, deviceId?: string): Promise<DutyStatus> {
  const response = await apiFetch('/partner/duty', {
    method: 'PUT',
    body: JSON.stringify({ onDuty, ...(deviceId ? { deviceId } : {}) }),
  });
  if (!response.ok) {
    throw new DutyApiError(response.status, await readError(response));
  }
  return (await response.json()) as DutyStatus;
}
