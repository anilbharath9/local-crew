import { Lead } from './entities/lead.entity';
import { LeadRouting } from './entities/lead-routing.entity';

/** Mask E.164 phone for partner views until disclosure is authorized (Req 16.3). */
export function maskPhoneE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  const last4 = digits.slice(-4);
  if (digits.length >= 12 && digits.startsWith('91')) {
    return `+91******${last4}`;
  }
  if (phone.startsWith('+')) {
    const ccLen = Math.max(1, digits.length - 10);
    return `+${digits.slice(0, ccLen)}${'*'.repeat(6)}${last4}`;
  }
  return `${'*'.repeat(6)}${last4}`;
}

export function summarizeAnswers(answers: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(answers ?? {})) {
    if (value == null || value === '') continue;
    const rendered =
      typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);
    parts.push(`${key}: ${rendered}`);
    if (parts.length >= 4) break;
  }
  return parts.length > 0 ? parts.join(' · ') : 'New service request';
}

export type PartnerLeadFeedItem = {
  id: string;
  status: string;
  categoryId: string;
  categoryName: string | null;
  requirementSummary: string;
  routedAt: string;
  expiresAt: string | null;
  slaSecondsRemaining: number | null;
  customer: {
    displayName: string;
    phoneMasked: string | null;
  };
};

export type PartnerLeadDetail = PartnerLeadFeedItem & {
  answers: Record<string, unknown>;
  attachments: unknown[];
  submittedAt: string | null;
  correlationId: string;
};

export function toPartnerLeadFeedItem(
  lead: Lead,
  routing: LeadRouting,
  now: Date = new Date(),
): PartnerLeadFeedItem {
  const expiresAt = lead.expiresAt ?? null;
  const slaSecondsRemaining =
    expiresAt != null
      ? Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000))
      : null;

  return {
    id: lead.id,
    status: lead.status,
    categoryId: lead.categoryId,
    categoryName: lead.category?.displayName ?? null,
    requirementSummary: summarizeAnswers(lead.answers ?? {}),
    routedAt: routing.routedAt.toISOString(),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    slaSecondsRemaining,
    customer: {
      displayName: lead.customer?.fullName?.trim() || 'Customer',
      phoneMasked: maskPhoneE164(lead.customer?.phoneE164),
    },
  };
}
