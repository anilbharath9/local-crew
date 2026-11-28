import { apiFetch } from '../../../shared/api/client';
import type {
  Locality,
  PartnerAvailability,
  StaffRosterItem,
  TeamRoster,
  VacationWindow,
  WorkingHours,
} from '../domain/types';

export class AvailabilityApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AvailabilityApiError';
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
  return `Request failed (${response.status})`;
}

async function throwIfNotOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw new AvailabilityApiError(response.status, await readError(response));
  }
}

export async function fetchAvailability(): Promise<PartnerAvailability> {
  const response = await apiFetch('/partner/availability');
  await throwIfNotOk(response);
  return (await response.json()) as PartnerAvailability;
}

export async function updateAvailability(body: {
  acceptingNewJobs?: boolean;
  workingHours?: WorkingHours[];
  vacations?: VacationWindow[];
  locality?: Locality;
}): Promise<PartnerAvailability> {
  const response = await apiFetch('/partner/availability', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  await throwIfNotOk(response);
  return (await response.json()) as PartnerAvailability;
}

export async function fetchTeam(): Promise<TeamRoster> {
  const response = await apiFetch('/partner/team');
  await throwIfNotOk(response);
  return (await response.json()) as TeamRoster;
}

export async function createStaff(body: {
  fullName: string;
  phoneE164?: string;
}): Promise<StaffRosterItem> {
  const response = await apiFetch('/partner/staff', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  await throwIfNotOk(response);
  return (await response.json()) as StaffRosterItem;
}

export async function updateStaffSkills(
  staffId: string,
  body: { categoryId: string; skillTags?: string[]; permittedVehicleTypes?: string[] },
): Promise<StaffRosterItem> {
  const response = await apiFetch(`/partner/staff/${staffId}/skills`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  await throwIfNotOk(response);
  return (await response.json()) as StaffRosterItem;
}

export async function updateStaffShifts(
  staffId: string,
  shifts: WorkingHours[],
): Promise<StaffRosterItem> {
  const response = await apiFetch(`/partner/staff/${staffId}/shifts`, {
    method: 'PUT',
    body: JSON.stringify({ shifts }),
  });
  await throwIfNotOk(response);
  return (await response.json()) as StaffRosterItem;
}

export async function updateStaffCoverage(
  staffId: string,
  body: {
    coverageLabel?: string;
    maxConcurrentJobs?: number;
    assignmentRules?: string;
    allowReplacements?: boolean;
  },
): Promise<StaffRosterItem> {
  const response = await apiFetch(`/partner/staff/${staffId}/coverage`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  await throwIfNotOk(response);
  return (await response.json()) as StaffRosterItem;
}

export async function updateStaffStatus(
  staffId: string,
  status: 'active' | 'inactive' | 'suspended',
): Promise<StaffRosterItem> {
  const response = await apiFetch(`/partner/staff/${staffId}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
  await throwIfNotOk(response);
  return (await response.json()) as StaffRosterItem;
}
