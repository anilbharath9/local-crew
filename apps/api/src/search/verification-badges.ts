/**
 * Scope-labeled verification badges for customer discovery (Req 15.1, 15.2).
 * Never emit a universal "100% safe" (or similar) claim.
 */

export type VerificationBadge = {
  code: string;
  label: string;
};

const EVIDENCE_BADGE_LABELS: Record<string, string> = {
  aadhaar: 'Identity reviewed',
  driving_license: 'Driving license verified',
  facility_registration: 'Facility registration reviewed',
  pan: 'PAN reviewed',
  gstin: 'GSTIN reviewed',
};

const FORBIDDEN_LABEL_PATTERN = /100%\s*safe|fully\s*safe|guaranteed\s*safe/i;

export function badgeLabelForEvidenceType(evidenceType: string): string | null {
  const label = EVIDENCE_BADGE_LABELS[evidenceType];
  if (!label) {
    return null;
  }
  if (FORBIDDEN_LABEL_PATTERN.test(label)) {
    return null;
  }
  return label;
}

export function buildVerificationBadges(evidenceTypes: string[]): VerificationBadge[] {
  const seen = new Set<string>();
  const badges: VerificationBadge[] = [];
  for (const type of evidenceTypes) {
    if (seen.has(type)) continue;
    seen.add(type);
    const label = badgeLabelForEvidenceType(type);
    if (!label) continue;
    badges.push({ code: type, label });
  }
  return badges;
}
