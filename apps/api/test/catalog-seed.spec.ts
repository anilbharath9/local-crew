import { describe, it, expect, vi } from 'vitest';
import { SERVICE_CATEGORY_SLUGS } from '@localcrew/shared-constants';
import { SEED_CATEGORIES, seedCatalog } from '../src/seeds/catalog.seed';
import { ServiceCategory } from '../src/catalog/entities/service-category.entity';
import { CategoryPolicyVersion } from '../src/catalog/entities/category-policy-version.entity';

describe('Task 18: Service Category Seeds & Policy Versions', () => {
  it('defines all service categories with [DEMO] displayName prefix and valid v1 question schemas', () => {
    const slugs = SEED_CATEGORIES.map((c) => c.slug);
    expect(slugs).toEqual([...SERVICE_CATEGORY_SLUGS]);

    for (const cat of SEED_CATEGORIES) {
      expect(cat.displayName.startsWith('[DEMO]')).toBe(true);
      expect(cat.pricingModels.length).toBeGreaterThan(0);
      expect(cat.questionSchema.version).toBe(1);
      expect(Array.isArray(cat.questionSchema.fields)).toBe(true);
      expect(cat.questionSchema.fields.length).toBeGreaterThan(0);
    }
  });

  it('seedCatalog inserts all categories and v1 policies idempotently', async () => {
    const storedCategories = new Map<string, any>();
    const storedPolicies = new Map<string, any>();

    const categoryRepo = {
      findOne: vi.fn(({ where }) => Promise.resolve(storedCategories.get(where.slug) ?? null)),
      create: vi.fn((data) => ({ id: `cat-${data.slug}`, ...data })),
      save: vi.fn((data) => {
        storedCategories.set(data.slug, data);
        return Promise.resolve(data);
      }),
    };

    const policyRepo = {
      findOne: vi.fn(({ where }) =>
        Promise.resolve(storedPolicies.get(`${where.categoryId}:${where.version}`) ?? null),
      ),
      create: vi.fn((data) => ({ id: `pol-${data.categoryId}-v${data.version}`, ...data })),
      save: vi.fn((data) => {
        storedPolicies.set(`${data.categoryId}:${data.version}`, data);
        return Promise.resolve(data);
      }),
    };

    const mockDataSource: any = {
      getRepository: vi.fn((entity) => {
        if (entity === ServiceCategory) return categoryRepo;
        if (entity === CategoryPolicyVersion) return policyRepo;
        throw new Error('Unexpected entity');
      }),
    };

    const firstRun = await seedCatalog(mockDataSource);
    expect(firstRun).toEqual({ categoriesSeeded: 9, policiesSeeded: 9 });

    // Second run must be idempotent (0 new inserts)
    const secondRun = await seedCatalog(mockDataSource);
    expect(secondRun).toEqual({ categoriesSeeded: 0, policiesSeeded: 0 });
  });
});
