export type QuestionFieldShowWhen = {
  field: string;
  equals: string | number | boolean;
};

export type QuestionField = {
  name: string;
  label?: string;
  type: 'text' | 'select' | 'number' | 'boolean';
  required?: boolean;
  options?: string[];
  showWhen?: QuestionFieldShowWhen;
  estimatedSeconds?: number;
};

export type CategorySafetyMessage = {
  id: string;
  whenField: string;
  whenIn: string[];
  severity: 'info' | 'warning' | 'high';
  message: string;
};

export type QuestionSchema = {
  version?: number;
  estimatedMinutes?: number;
  allowPhotos?: boolean;
  allowVideo?: boolean;
  beforeAfterMediaRequiresPermission?: boolean;
  safetyMessages?: CategorySafetyMessage[];
  fields?: QuestionField[];
  subcategories?: Record<
    string,
    { label?: string; fields: QuestionField[]; estimatedMinutes?: number }
  >;
};

/** Active safety banners for the current questionnaire answers (Req 32.5). */
export function activeSafetyMessages(
  schema: QuestionSchema | null | undefined,
  answers: Record<string, unknown>,
): CategorySafetyMessage[] {
  const messages = schema?.safetyMessages ?? [];
  return messages.filter((item) => {
    const value = answers[item.whenField];
    if (typeof value !== 'string') return false;
    return item.whenIn.includes(value);
  });
}

export type LeadAttachment = {
  localUri?: string;
  storageKey: string;
  publicUrl?: string | null;
  mimeType: string;
};

export type LeadDraft = {
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  listingId?: string;
  partnerDisplayName?: string;
  answers: Record<string, unknown>;
  attachments: LeadAttachment[];
  idempotencyKey: string;
  updatedAt: string;
};

export type CreateLeadResponse = {
  id: string;
  status: string;
  answers?: Record<string, unknown>;
};

export function isFieldVisible(
  field: QuestionField,
  answers: Record<string, unknown>,
): boolean {
  if (!field.showWhen) return true;
  return answers[field.showWhen.field] === field.showWhen.equals;
}

export function visibleFields(
  schema: QuestionSchema | null | undefined,
  answers: Record<string, unknown>,
): QuestionField[] {
  const base = schema?.fields ?? [];
  const selected = typeof answers.subcategory === 'string' ? answers.subcategory : undefined;
  const nested = selected && schema?.subcategories?.[selected]?.fields
    ? schema.subcategories[selected]!.fields
    : [];
  const byName = new Map<string, QuestionField>();
  for (const field of [...base, ...nested]) {
    byName.set(field.name, field);
  }
  return Array.from(byName.values()).filter((field) => isFieldVisible(field, answers));
}

/** Estimated remaining seconds from current step index through remaining visible fields. */
export function estimateRemainingSeconds(
  schema: QuestionSchema | null | undefined,
  answers: Record<string, unknown>,
  fromIndex: number,
): number {
  const fields = visibleFields(schema, answers);
  const remaining = fields.slice(Math.max(fromIndex, 0));
  const fieldSeconds = remaining.reduce(
    (sum, field) => sum + (field.estimatedSeconds ?? 25),
    0,
  );
  if (schema?.estimatedMinutes != null && fields.length > 0) {
    const baseline = schema.estimatedMinutes * 60;
    const ratio = remaining.length / fields.length;
    return Math.max(fieldSeconds, Math.round(baseline * ratio));
  }
  return fieldSeconds;
}

export function createIdempotencyKey(): string {
  return `lead-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
