import { SetMetadata } from '@nestjs/common';

export const REQUIRES_ENROLLMENT_KEY = 'requires_enrollment_category';

/**
 * Require the authenticated partner to have an 'approved' enrollment
 * for the specified categorySlug (or dynamic param/body categorySlug if omitted).
 */
export const RequiresEnrollment = (categorySlug?: string) =>
  SetMetadata(REQUIRES_ENROLLMENT_KEY, categorySlug ?? '__DYNAMIC__');
