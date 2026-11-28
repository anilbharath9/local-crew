import { apiFetch } from '../../../shared/api/client';
import type { CreateLeadResponse, LeadAttachment, QuestionSchema } from '../domain/types';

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

export type CategoryDetail = {
  category: {
    id: string;
    slug: string;
    displayName: string;
    description?: string | null;
  };
  activePolicy: {
    questionSchema?: QuestionSchema;
  } | null;
};

export async function fetchCategoryDetail(categoryIdOrSlug: string): Promise<CategoryDetail> {
  const response = await apiFetch(`/catalog/categories/${encodeURIComponent(categoryIdOrSlug)}`, {
    skipAuth: true,
  });
  if (!response.ok) {
    throw new LeadsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CategoryDetail;
}

export async function createLead(
  body: {
    categoryId: string;
    listingId?: string;
    answers: Record<string, unknown>;
    attachments?: Array<{ storageKey: string; publicUrl?: string | null; mimeType?: string }>;
    beforeAfterMediaPermission?: boolean;
    submit?: boolean;
  },
  idempotencyKey: string,
): Promise<CreateLeadResponse> {
  const response = await apiFetch('/leads', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new LeadsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CreateLeadResponse;
}

export async function submitLead(
  leadId: string,
  idempotencyKey: string,
): Promise<CreateLeadResponse> {
  const response = await apiFetch(`/leads/${leadId}/submit`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  if (!response.ok) {
    throw new LeadsApiError(response.status, await readError(response));
  }
  return (await response.json()) as CreateLeadResponse;
}

export type PresignResult = {
  uploadUrl: string;
  storageKey: string;
  headers: Record<string, string>;
  publicUrl?: string | null;
};

export async function presignLeadAttachment(input: {
  mimeType: string;
  fileSizeBytes: number;
  fileName?: string;
}): Promise<PresignResult> {
  const response = await apiFetch('/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({
      purpose: 'lead_attachment',
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      fileName: input.fileName,
    }),
  });
  if (!response.ok) {
    throw new LeadsApiError(response.status, await readError(response));
  }
  return (await response.json()) as PresignResult;
}

export function attachmentsForApi(attachments: LeadAttachment[]) {
  return attachments.map((item) => ({
    storageKey: item.storageKey,
    publicUrl: item.publicUrl ?? null,
    mimeType: item.mimeType,
  }));
}
