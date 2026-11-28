export type WorkingHours = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isAvailable?: boolean;
};

export type VacationWindow = {
  effectiveFrom: string;
  effectiveTo: string;
};

export type Locality = {
  type: 'radius' | 'pincode';
  radiusKm?: number;
  pincodes?: string[];
  origin?: { lat: number; lng: number };
  label?: string;
};

export type PartnerAvailability = {
  partnerId: string;
  partnerType: 'individual' | 'organization';
  acceptingNewJobs: boolean;
  workingHours: WorkingHours[];
  vacations: VacationWindow[];
  locality: Locality | null;
  nextFreeTime: string | null;
  remainingCapacity: number | null;
};

export type StaffCoverage = {
  coverageLabel: string | null;
  maxConcurrentJobs: number | null;
  assignmentRules: string | null;
  allowReplacements: boolean;
};

export type StaffRosterItem = {
  id: string;
  fullName: string;
  phoneE164: string | null;
  status: string;
  skills: Array<{
    id: string;
    categoryId: string;
    skillTags: string[];
    permittedVehicleTypes: string[];
  }>;
  shifts: WorkingHours[];
  coverage: StaffCoverage;
};

export type TeamRoster = {
  partnerType: 'individual' | 'organization';
  staff: StaffRosterItem[];
};

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const DEFAULT_WORKING_HOURS: WorkingHours[] = [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
  dayOfWeek,
  startTime: '09:00',
  endTime: '18:00',
  isAvailable: true,
}));
