import { apiFetch } from '../../../shared/api/client';

export type ContactViewResponse = {
  partnerId: string;
  listingId: string | null;
  contactNumber: string;
  viewedAt: string;
  contactCase: {
    leadId: string;
    status: string;
    pendingConfirmation: true;
  };
};

export async function recordContactView(
  partnerId: string,
  listingId?: string,
): Promise<ContactViewResponse> {
  const response = await apiFetch(`/providers/${encodeURIComponent(partnerId)}/contact-view`, {
    method: 'POST',
    body: JSON.stringify(listingId ? { listingId } : {}),
  });
  if (!response.ok) {
    let message = `Contact reveal failed (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      if (typeof body.message === 'string') message = body.message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return (await response.json()) as ContactViewResponse;
}
