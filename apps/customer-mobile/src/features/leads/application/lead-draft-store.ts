import {
  deletePersistedKey,
  getPersistedString,
  setPersistedString,
} from '../../../shared/storage/mmkv';
import type { LeadDraft } from '../domain/types';

const DRAFT_PREFIX = 'localcrew.customer.leadDraft.';

function draftKey(categorySlug: string, listingId?: string): string {
  return `${DRAFT_PREFIX}${categorySlug}:${listingId ?? 'any'}`;
}

export function saveLeadDraft(draft: LeadDraft): void {
  setPersistedString(draftKey(draft.categorySlug, draft.listingId), JSON.stringify(draft));
}

export function loadLeadDraft(
  categorySlug: string,
  listingId?: string,
): LeadDraft | null {
  const raw = getPersistedString(draftKey(categorySlug, listingId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LeadDraft;
  } catch {
    return null;
  }
}

export function clearLeadDraft(categorySlug: string, listingId?: string): void {
  deletePersistedKey(draftKey(categorySlug, listingId));
}
