import { apiFetch } from '../../../shared/api/client';

export type CreateCallbackResponse = {
  callback: {
    id: string;
    status: string;
    partnerId: string;
    leadId: string | null;
  };
  contactCase: {
    leadId: string;
    status: string;
    pendingConfirmation: true;
  };
};

export async function createCallbackRequest(input: {
  partnerId: string;
  listingId?: string;
  note?: string;
}): Promise<CreateCallbackResponse> {
  const response = await apiFetch('/callbacks', {
    method: 'POST',
    body: JSON.stringify({
      partnerId: input.partnerId,
      listingId: input.listingId,
      note: input.note,
    }),
  });
  if (!response.ok) {
    let message = `Callback request failed (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      if (typeof body.message === 'string') message = body.message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return (await response.json()) as CreateCallbackResponse;
}
