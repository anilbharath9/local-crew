import { apiFetch } from '../../../shared/api/client';
import type { LeadResponseType, PartnerLeadDetail, PartnerLeadFeedItem } from '../domain/types';

export class LeadsApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'LeadsApiError';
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
  return `Lead request failed (${response.status})`;
}

export async function fetchPartnerLeads(): Promise<PartnerLeadFeedItem[]> {
  const response = await apiFetch('/partner/leads');
  if (!response.ok) {
    throw new LeadsApiError(response.status, await readError(response));
  }
  return (await response.json()) as PartnerLeadFeedItem[];
}

export async function fetchPartnerLead(leadId: string): Promise<PartnerLeadDetail> {
  const response = await apiFetch(`/partner/leads/${leadId}`);
  if (!response.ok) {
    throw new LeadsApiError(response.status, await readError(response));
  }
  return (await response.json()) as PartnerLeadDetail;
}

export type RespondToLeadResult =
  | { queued: false; data: unknown }
  | { queued: true; message: string };

export async function respondToLead(
  leadId: string,
  body: {
    responseType: LeadResponseType;
    reason?: string;
    amountPaise?: number;
    currency?: string;
    quoteBasis?: string;
    suggestedSlotStart?: string;
    suggestedSlotEnd?: string;
  },
): Promise<RespondToLeadResult> {
  const { respondToLeadOfflineAware } = await import(
    '../../offline-queue/application/offline-mutations'
  );

  const outcome = await respondToLeadOfflineAware(
    leadId,
    body,
    async (id, payload, idempotencyKey) => {
      const response = await apiFetch(`/leads/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      if (!response.ok) {
        throw new LeadsApiError(response.status, await readError(response));
      }
      return response.json();
    },
  );

  if (outcome.status === 'queued') {
    return {
      queued: true,
      message: 'Saved offline — will sync when you are back online',
    };
  }
  return { queued: false, data: outcome.result };
}
