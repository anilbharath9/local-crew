import { DataSource } from 'typeorm';
import { ServiceCategorySlug } from '@localcrew/shared-constants';
import { ServiceCategory } from '../catalog/entities/service-category.entity';
import { CategoryPolicyVersion } from '../catalog/entities/category-policy-version.entity';
import {
  PLUMBING_CANCELLATION_POLICY,
  PLUMBING_COMPLAINT_SLA,
} from '../catalog/plumbing-profile';

export type CategorySafetyMessage = {
  id: string;
  whenField: string;
  whenIn: string[];
  severity: 'info' | 'warning' | 'high';
  message: string;
};

export interface CategorySeedDefinition {
  slug: ServiceCategorySlug;
  displayName: string;
  description: string;
  sortOrder: number;
  pricingModels: string[];
  questionSchema: {
    version: number;
    estimatedMinutes?: number;
    allowPhotos?: boolean;
    allowVideo?: boolean;
    beforeAfterMediaRequiresPermission?: boolean;
    safetyMessages?: CategorySafetyMessage[];
    fields: Array<{
      name: string;
      label: string;
      type: 'text' | 'select' | 'number' | 'boolean';
      required: boolean;
      options?: string[];
      showWhen?: { field: string; equals: string | number | boolean };
      estimatedSeconds?: number;
    }>;
    subcategories?: Record<
      string,
      {
        label: string;
        estimatedMinutes?: number;
        fields: Array<{
          name: string;
          label: string;
          type: 'text' | 'select' | 'number' | 'boolean';
          required: boolean;
          options?: string[];
          showWhen?: { field: string; equals: string | number | boolean };
          estimatedSeconds?: number;
        }>;
      }
    >;
  };
  verificationRequirements: {
    aadhaarRequired: boolean;
    faceLivenessRequired: boolean;
    drivingLicenseRequired?: boolean;
  };
  cancellationPolicy?: Record<string, unknown>;
  slaConfig?: Record<string, unknown>;
}

export const SEED_CATEGORIES: readonly CategorySeedDefinition[] = [
  {
    slug: 'electrical',
    displayName: '[DEMO] Electrical',
    description:
      'Electricians for wiring, repairs, appliance installation, and panel work in Sircilla and nearby areas.',
    sortOrder: 1,
    pricingModels: ['fixed-price', 'quote-required', 'inspection-fee'],
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
    },
    questionSchema: {
      version: 1,
      estimatedMinutes: 5,
      allowPhotos: true,
      safetyMessages: [
        {
          id: 'electrical_main_line',
          whenField: 'work_type',
          whenIn: ['main_line_fault', 'panel_upgrade', 'three_phase_work'],
          severity: 'high',
          message:
            'This may involve main supply or panel work. Keep clear of live boards until a verified electrician isolates power. For life-threatening emergencies call 112.',
        },
        {
          id: 'electrical_burning_smell',
          whenField: 'symptoms',
          whenIn: ['burning_smell', 'sparking', 'smoke'],
          severity: 'high',
          message:
            'Burning smell, sparking, or smoke can be dangerous. Switch off the relevant MCB if safe, ventilate, and avoid water near the fault. Call 112 if anyone is hurt.',
        },
      ],
      fields: [
        {
          name: 'work_type',
          label: 'Fault or installation type',
          type: 'select',
          required: true,
          options: [
            'power_outage',
            'short_circuit',
            'switch_socket_fault',
            'fan_light_fitting',
            'wiring_new',
            'appliance_installation',
            'inverter_ups',
            'main_line_fault',
            'panel_upgrade',
            'three_phase_work',
            'inspection',
            'other',
          ],
          estimatedSeconds: 25,
        },
        {
          name: 'symptoms',
          label: 'What symptoms are you seeing?',
          type: 'select',
          required: true,
          options: [
            'no_power',
            'tripping_mcb',
            'burning_smell',
            'sparking',
            'smoke',
            'flickering',
            'overheating',
            'noise',
            'none_installation',
            'other',
          ],
          estimatedSeconds: 20,
        },
        {
          name: 'urgency',
          label: 'How urgent is this?',
          type: 'select',
          required: true,
          options: ['emergency_now', 'today', 'this_week', 'flexible'],
          estimatedSeconds: 15,
        },
        {
          name: 'property_type',
          label: 'Property type',
          type: 'select',
          required: true,
          options: ['apartment', 'independent_house', 'shop', 'office', 'other'],
          estimatedSeconds: 15,
        },
        {
          name: 'service_location',
          label: 'Service location (area / landmark in Sircilla)',
          type: 'text',
          required: true,
          estimatedSeconds: 30,
        },
        {
          name: 'desired_time',
          label: 'Preferred visit time',
          type: 'select',
          required: true,
          options: ['asap', 'morning', 'afternoon', 'evening', 'specific_slot_later'],
          estimatedSeconds: 15,
        },
        {
          name: 'notes',
          label: 'Anything else we should know?',
          type: 'text',
          required: false,
          estimatedSeconds: 25,
        },
      ],
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
  },
  {
    slug: 'plumbing',
    displayName: '[DEMO] Plumbing',
    description:
      'Plumbers for leak repairs, blockages, pipe fitting, and bathroom work in Sircilla and nearby areas.',
    sortOrder: 2,
    pricingModels: ['fixed-price', 'quote-required', 'inspection-fee'],
    questionSchema: {
      version: 1,
      estimatedMinutes: 4,
      allowPhotos: true,
      allowVideo: true,
      fields: [
        {
          name: 'problem_type',
          label: 'What plumbing problem do you have?',
          type: 'select',
          required: true,
          options: [
            'leak',
            'blockage_drain',
            'no_water_pressure',
            'tap_mixer_fault',
            'toilet_cistern',
            'pipe_burst',
            'water_tank',
            'bathroom_fitting',
            'installation_new',
            'maintenance',
            'other',
          ],
          estimatedSeconds: 25,
        },
        {
          name: 'severity',
          label: 'How severe is it?',
          type: 'select',
          required: true,
          options: ['minor', 'moderate', 'major_flooding_risk', 'no_water_at_all'],
          estimatedSeconds: 15,
        },
        {
          name: 'urgency',
          label: 'How urgent is this?',
          type: 'select',
          required: true,
          options: ['emergency_now', 'today', 'this_week', 'flexible'],
          estimatedSeconds: 15,
        },
        {
          name: 'service_location',
          label: 'Service location (area / landmark in Sircilla)',
          type: 'text',
          required: true,
          estimatedSeconds: 30,
        },
        {
          name: 'preferred_action',
          label: 'What do you need first?',
          type: 'select',
          required: true,
          options: ['visit', 'quote'],
          estimatedSeconds: 15,
        },
        {
          name: 'notes',
          label: 'Anything else we should know?',
          type: 'text',
          required: false,
          estimatedSeconds: 25,
        },
      ],
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
    cancellationPolicy: { ...PLUMBING_CANCELLATION_POLICY },
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
      complaintRefundDispute: { ...PLUMBING_COMPLAINT_SLA },
      leadSlaMinutes: 30,
    },
  },
  {
    slug: 'cleaning',
    displayName: '[DEMO] Cleaning',
    description:
      'House cleaning, AC service, and water purifier care in Sircilla — agency or specialist teams.',
    sortOrder: 3,
    pricingModels: ['fixed-price', 'hourly', 'quote-required', 'package'],
    questionSchema: {
      version: 1,
      estimatedMinutes: 5,
      allowPhotos: true,
      allowVideo: true,
      beforeAfterMediaRequiresPermission: true,
      fields: [
        {
          name: 'subcategory',
          label: 'Which service do you need?',
          type: 'select',
          required: true,
          options: ['house_cleaning', 'ac_service', 'water_purifier'],
          estimatedSeconds: 20,
        },
      ],
      subcategories: {
        house_cleaning: {
          label: 'House cleaning',
          estimatedMinutes: 5,
          fields: [
            {
              name: 'property_type',
              label: 'Property type',
              type: 'select',
              required: true,
              options: ['apartment', 'independent_house', 'villa', 'office'],
            },
            { name: 'rooms', label: 'Number of rooms', type: 'number', required: true },
            {
              name: 'area_size',
              label: 'Approx area / size',
              type: 'select',
              required: true,
              options: ['1bhk', '2bhk', '3bhk', '4bhk_plus', 'other'],
            },
            {
              name: 'dirt_level',
              label: 'Dirt / effort level',
              type: 'select',
              required: true,
              options: ['light', 'moderate', 'heavy'],
            },
            {
              name: 'supplies',
              label: 'Cleaning supplies',
              type: 'select',
              required: true,
              options: ['partner_brings', 'customer_provides', 'shared'],
            },
            {
              name: 'duration',
              label: 'Duration',
              type: 'select',
              required: true,
              options: ['half_day', 'full_day'],
            },
            {
              name: 'visit_frequency',
              label: 'Visit frequency',
              type: 'select',
              required: true,
              options: ['one_time', 'weekly', 'monthly'],
            },
            {
              name: 'preferred_date',
              label: 'Preferred date (YYYY-MM-DD or ASAP)',
              type: 'text',
              required: true,
            },
          ],
        },
        ac_service: {
          label: 'AC cleaning / service',
          estimatedMinutes: 4,
          fields: [
            {
              name: 'ac_type',
              label: 'AC type',
              type: 'select',
              required: true,
              options: ['split', 'window', 'cassette', 'central', 'other'],
            },
            { name: 'ac_count', label: 'Number of ACs', type: 'number', required: true },
            {
              name: 'tonnage',
              label: 'Tonnage if known',
              type: 'select',
              required: false,
              options: ['1', '1.5', '2', '2_plus', 'unknown'],
            },
            {
              name: 'access_height',
              label: 'Access / height',
              type: 'select',
              required: true,
              options: ['easy_indoor', 'high_wall', 'outdoor_unit_difficult', 'unknown'],
            },
            {
              name: 'symptoms',
              label: 'Symptoms',
              type: 'select',
              required: true,
              options: [
                'not_cooling',
                'water_leak',
                'noise',
                'smell',
                'routine_service',
                'other',
              ],
            },
            {
              name: 'tools_needed',
              label: 'Special tools expected',
              type: 'select',
              required: false,
              options: ['standard_kit', 'gas_refill_kit', 'ladder', 'unknown'],
            },
            {
              name: 'additional_charges_ok',
              label: 'OK with additional parts charges if needed?',
              type: 'boolean',
              required: true,
            },
          ],
        },
        water_purifier: {
          label: 'Water purifier servicing',
          estimatedMinutes: 4,
          fields: [
            {
              name: 'purifier_type',
              label: 'Purifier type',
              type: 'select',
              required: true,
              options: ['ro', 'uv', 'uf', 'ro_uv', 'other'],
            },
            { name: 'brand', label: 'Brand', type: 'text', required: true },
            {
              name: 'filter_replacement',
              label: 'Filter replacement needed?',
              type: 'boolean',
              required: true,
            },
            {
              name: 'membrane_replacement',
              label: 'Membrane replacement needed?',
              type: 'boolean',
              required: true,
            },
            {
              name: 'sanitization',
              label: 'Sanitization required?',
              type: 'boolean',
              required: true,
            },
            { name: 'leakage', label: 'Is there leakage?', type: 'boolean', required: true },
            {
              name: 'installation',
              label: 'New installation?',
              type: 'boolean',
              required: true,
            },
            { name: 'model', label: 'Model (if known)', type: 'text', required: false },
            { name: 'observed_tds', label: 'Observed TDS (optional)', type: 'number', required: false },
            {
              name: 'symptoms',
              label: 'Symptoms',
              type: 'select',
              required: true,
              options: ['low_flow', 'taste_issue', 'leak', 'no_power', 'routine', 'other'],
            },
            {
              name: 'expected_parts',
              label: 'Expected parts',
              type: 'text',
              required: false,
            },
          ],
        },
      },
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
    },
  },
  {
    slug: 'car_drivers',
    displayName: '[DEMO] Car Drivers',
    description: 'Verified drivers for own or rented vehicles in Sircilla and nearby areas.',
    sortOrder: 4,
    pricingModels: ['hourly', 'daily', 'fixed-price', 'quote-required'],
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
    },
    questionSchema: {
      version: 1,
      estimatedMinutes: 5,
      allowPhotos: false,
      fields: [
        {
          name: 'trip_type',
          label: 'Trip type',
          type: 'select',
          required: true,
          options: ['one_way', 'local_hourly', 'outstation', 'multi_day'],
          estimatedSeconds: 20,
        },
        {
          name: 'pickup_location',
          label: 'Pickup location',
          type: 'text',
          required: true,
          estimatedSeconds: 25,
        },
        {
          name: 'dropoff_location',
          label: 'Drop-off location (if known)',
          type: 'text',
          required: false,
          estimatedSeconds: 20,
        },
        {
          name: 'trip_datetime',
          label: 'Trip date and time',
          type: 'text',
          required: true,
          estimatedSeconds: 20,
        },
        {
          name: 'duration_hours',
          label: 'Approximate duration (hours)',
          type: 'number',
          required: true,
          showWhen: { field: 'trip_type', equals: 'local_hourly' },
          estimatedSeconds: 15,
        },
        {
          name: 'vehicle_ownership',
          label: 'Vehicle ownership',
          type: 'select',
          required: true,
          options: ['own_vehicle', 'rented_vehicle'],
          estimatedSeconds: 15,
        },
        {
          name: 'vehicle_class',
          label: 'Vehicle class',
          type: 'select',
          required: true,
          options: ['hatchback', 'sedan', 'suv', 'mpv', 'other'],
          estimatedSeconds: 15,
        },
        {
          name: 'transmission_preference',
          label: 'Transmission preference',
          type: 'select',
          required: false,
          options: ['manual', 'automatic', 'either'],
          estimatedSeconds: 10,
        },
        {
          name: 'min_experience_years',
          label: 'Minimum driver experience (years)',
          type: 'number',
          required: false,
          estimatedSeconds: 10,
        },
        {
          name: 'language_preference',
          label: 'Preferred language',
          type: 'select',
          required: false,
          options: ['te', 'hi', 'en', 'any'],
          estimatedSeconds: 10,
        },
      ],
    },
    verificationRequirements: {
      aadhaarRequired: true,
      faceLivenessRequired: true,
      drivingLicenseRequired: true,
    },
  },
  {
    slug: 'ambulance',
    displayName: '[DEMO] Ambulance',
    description:
      'Verified private ambulance directory for Sircilla — contact-first Direct Call; 112/108 always shown.',
    sortOrder: 5,
    pricingModels: ['contact-only', 'fixed-price', 'quote-required'],
    questionSchema: {
      version: 1,
      estimatedMinutes: 4,
      allowPhotos: false,
      fields: [
        {
          name: 'transport_urgency',
          label: 'Emergency or non-emergency transport?',
          type: 'select',
          required: true,
          options: ['emergency', 'non_emergency'],
        },
        {
          name: 'transport_type',
          label: 'Transport type',
          type: 'select',
          required: true,
          options: ['basic_life_support', 'advanced_life_support', 'patient_transfer', 'wheelchair_van'],
        },
        { name: 'pickup_location', label: 'Pickup location', type: 'text', required: true },
        { name: 'destination', label: 'Destination', type: 'text', required: true },
        {
          name: 'mobility_needs',
          label: 'Wheelchair / stretcher needs',
          type: 'select',
          required: true,
          options: ['none', 'wheelchair', 'stretcher', 'both'],
        },
        { name: 'preferred_time', label: 'Preferred time', type: 'text', required: true },
        {
          name: 'attendant_needed',
          label: 'Attendant needed?',
          type: 'boolean',
          required: true,
        },
        {
          name: 'operator_preference',
          label: 'Operator preference (optional)',
          type: 'text',
          required: false,
        },
      ],
    },
    verificationRequirements: {
      aadhaarRequired: true,
      faceLivenessRequired: true,
      drivingLicenseRequired: true,
    },
    slaConfig: {
      contactFirst: true,
      ambulanceFullBookingLifecycleDefault: false,
      confirmationNudgeMinutes: 15,
    },
  },
  {
    slug: 'hospital',
    displayName: '[DEMO] Hospital',
    description:
      'Verified hospital directory in Sircilla — informational facility + best services; optional enquiry; no contact-first booking lifecycle; no live bed or ICU claims.',
    sortOrder: 6,
    pricingModels: ['informational-listing', 'contact-only'],
    questionSchema: {
      version: 1,
      estimatedMinutes: 3,
      allowPhotos: false,
      fields: [
        {
          name: 'inquiry_type',
          label: 'Inquiry type',
          type: 'select',
          required: true,
          options: ['department_info', 'visiting_hours', 'appointment_inquiry', 'emergency_guidance'],
        },
        {
          name: 'department',
          label: 'Department / Specialty',
          type: 'text',
          required: false,
        },
        {
          name: 'preferred_visit_window',
          label: 'Preferred visit window (optional)',
          type: 'text',
          required: false,
        },
        {
          name: 'notes',
          label: 'Notes for hospital support',
          type: 'text',
          required: false,
        },
      ],
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
    slaConfig: {
      contactFirst: false,
      informationalListingOnly: true,
      directoryQueryOnly: true,
      blockLiveBedClaims: true,
      emergencyQueryGuidance:
        'Redirect emergency queries to hospital support contact or 112/108 — never claim nearby beds are available.',
    },
  },
  {
    slug: 'paint_artists',
    displayName: '[DEMO] Paint Artists',
    description:
      'Interior and exterior paint crews in Sircilla — contact-first Direct Call, then quote/book with atomic equipment holds.',
    sortOrder: 7,
    pricingModels: ['quote-required', 'fixed-price', 'package'],
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
    },
    questionSchema: {
      version: 1,
      estimatedMinutes: 4,
      allowPhotos: true,
      fields: [
        {
          name: 'work_type',
          label: 'Paint work type',
          type: 'select',
          required: true,
          options: [
            'interior_walls',
            'exterior_walls',
            'texture_finish',
            'wood_enamel',
            'full_home_repaint',
            'touch_up',
          ],
        },
        {
          name: 'property_type',
          label: 'Property type',
          type: 'select',
          required: true,
          options: ['apartment', 'independent_house', 'shop', 'office', 'other'],
        },
        { name: 'approx_area_sqft', label: 'Approximate area (sq ft)', type: 'number', required: true },
        {
          name: 'preferred_start',
          label: 'Preferred start date / window',
          type: 'text',
          required: true,
        },
        {
          name: 'surface_condition',
          label: 'Surface condition',
          type: 'select',
          required: true,
          options: ['new_construction', 'good', 'peeling_damp', 'unknown'],
        },
        {
          name: 'budget_band',
          label: 'Budget band',
          type: 'select',
          required: true,
          options: ['under_5k', '5k_15k', '15k_40k', '40k_plus', 'discuss'],
        },
      ],
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
  },
  {
    slug: 'photographers',
    displayName: '[DEMO] Photographers',
    description:
      'Wedding and event photographers in Sircilla — contact-first Direct Call / Request Callback (same pattern as car drivers & ambulance).',
    sortOrder: 8,
    pricingModels: ['contact-only', 'package', 'quote-required', 'fixed-price'],
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
    },
    questionSchema: {
      version: 1,
      estimatedMinutes: 4,
      allowPhotos: false,
      fields: [
        {
          name: 'shoot_type',
          label: 'Shoot type',
          type: 'select',
          required: true,
          options: [
            'wedding',
            'engagement',
            'birthday',
            'corporate_event',
            'portrait',
            'product',
            'other',
          ],
        },
        { name: 'event_datetime', label: 'Event date and time', type: 'text', required: true },
        { name: 'venue_or_location', label: 'Venue / location', type: 'text', required: true },
        {
          name: 'coverage_hours',
          label: 'Coverage hours (approx)',
          type: 'number',
          required: true,
        },
        {
          name: 'video_needed',
          label: 'Video coverage needed?',
          type: 'boolean',
          required: true,
        },
        {
          name: 'budget_band',
          label: 'Budget band',
          type: 'select',
          required: true,
          options: ['under_5k', '5k_15k', '15k_40k', '40k_plus', 'discuss'],
        },
      ],
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
  },
  {
    slug: 'interior_designers',
    displayName: '[DEMO] Interior Designers',
    description:
      'Home and shop interior designers in Sircilla — contact-first Direct Call / Request Callback (same pattern as other non-hospital services).',
    sortOrder: 9,
    pricingModels: ['contact-only', 'quote-required', 'package', 'fixed-price'],
    slaConfig: {
      contactFirst: true,
      confirmationNudgeMinutes: 15,
    },
    questionSchema: {
      version: 1,
      estimatedMinutes: 4,
      allowPhotos: true,
      fields: [
        {
          name: 'project_type',
          label: 'Project type',
          type: 'select',
          required: true,
          options: [
            'full_home',
            'single_room',
            'kitchen',
            'office_shop',
            'consultation_only',
            'other',
          ],
        },
        {
          name: 'property_type',
          label: 'Property type',
          type: 'select',
          required: true,
          options: ['apartment', 'independent_house', 'shop', 'office', 'other'],
        },
        { name: 'approx_area_sqft', label: 'Approximate area (sq ft)', type: 'number', required: true },
        {
          name: 'preferred_start',
          label: 'Preferred start / visit window',
          type: 'text',
          required: true,
        },
        {
          name: 'style_preference',
          label: 'Style preference',
          type: 'select',
          required: false,
          options: ['modern', 'minimal', 'traditional', 'mixed', 'not_sure'],
        },
        {
          name: 'budget_band',
          label: 'Budget band',
          type: 'select',
          required: true,
          options: ['under_25k', '25k_1L', '1L_5L', '5L_plus', 'discuss'],
        },
      ],
    },
    verificationRequirements: { aadhaarRequired: true, faceLivenessRequired: false },
  },
];

export async function seedCatalog(
  dataSource: DataSource,
): Promise<{ categoriesSeeded: number; policiesSeeded: number }> {
  const categoryRepo = dataSource.getRepository(ServiceCategory);
  const policyRepo = dataSource.getRepository(CategoryPolicyVersion);

  let categoriesSeeded = 0;
  let policiesSeeded = 0;

  // Legacy rename: artists → paint_artists (display + slug).
  const legacyArtists = await categoryRepo.findOne({ where: { slug: 'artists' } });
  if (legacyArtists) {
    legacyArtists.slug = 'paint_artists';
    legacyArtists.displayName = '[DEMO] Paint Artists';
    legacyArtists.description =
      'Interior and exterior paint crews in Sircilla — contact-first Direct Call, then quote/book with atomic equipment holds.';
    legacyArtists.sortOrder = 7;
    await categoryRepo.save(legacyArtists);
  }

  for (const item of SEED_CATEGORIES) {
    let category = await categoryRepo.findOne({ where: { slug: item.slug } });
    if (!category) {
      category = categoryRepo.create({
        slug: item.slug,
        displayName: item.displayName,
        description: item.description,
        sortOrder: item.sortOrder,
        isHidden: false,
      });
      category = await categoryRepo.save(category);
      categoriesSeeded += 1;
    } else if (
      category.displayName !== item.displayName ||
      category.description !== item.description ||
      category.sortOrder !== item.sortOrder
    ) {
      category.displayName = item.displayName;
      category.description = item.description;
      category.sortOrder = item.sortOrder;
      await categoryRepo.save(category);
    }

    const existingPolicy = await policyRepo.findOne({
      where: { categoryId: category.id, version: 1 },
    });
    const cancellationPolicy = item.cancellationPolicy ?? {};
    const slaConfig = item.slaConfig ?? {};

    if (!existingPolicy) {
      const policy = policyRepo.create({
        categoryId: category.id,
        version: 1,
        questionSchema: item.questionSchema,
        pricingModels: item.pricingModels,
        matchingRules: {},
        eligibilityRequirements: {},
        verificationRequirements: item.verificationRequirements,
        cancellationPolicy,
        slaConfig,
        effectiveFrom: new Date(),
        effectiveTo: null,
      });
      await policyRepo.save(policy);
      policiesSeeded += 1;
    } else {
      // Keep v1 policy schemas in sync on re-seed (Phase 8 category expansions).
      const schemaChanged =
        JSON.stringify(existingPolicy.questionSchema) !== JSON.stringify(item.questionSchema);
      const pricingChanged =
        JSON.stringify(existingPolicy.pricingModels) !== JSON.stringify(item.pricingModels);
      const verificationChanged =
        JSON.stringify(existingPolicy.verificationRequirements) !==
        JSON.stringify(item.verificationRequirements);
      const cancellationChanged =
        JSON.stringify(existingPolicy.cancellationPolicy ?? {}) !==
        JSON.stringify(cancellationPolicy);
      const slaChanged =
        JSON.stringify(existingPolicy.slaConfig ?? {}) !== JSON.stringify(slaConfig);
      if (
        schemaChanged ||
        pricingChanged ||
        verificationChanged ||
        cancellationChanged ||
        slaChanged
      ) {
        existingPolicy.questionSchema = item.questionSchema;
        existingPolicy.pricingModels = [...item.pricingModels];
        existingPolicy.verificationRequirements = item.verificationRequirements;
        existingPolicy.cancellationPolicy = cancellationPolicy;
        existingPolicy.slaConfig = slaConfig;
        await policyRepo.save(existingPolicy);
      }
    }

    if (
      category.displayName !== item.displayName ||
      category.description !== item.description ||
      category.sortOrder !== item.sortOrder
    ) {
      category.displayName = item.displayName;
      category.description = item.description;
      category.sortOrder = item.sortOrder;
      await categoryRepo.save(category);
    }
  }

  return { categoriesSeeded, policiesSeeded };
}
