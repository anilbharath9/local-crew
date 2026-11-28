import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { CatalogService } from '../src/catalog/catalog.service';

describe('Task 17: CatalogService', () => {
  let catalogService: CatalogService;
  let mockCategoryRepo: any;
  let mockPolicyRepo: any;

  const sampleCategory = {
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'electrical',
    displayName: 'Electrical',
    sortOrder: 1,
    isHidden: false,
  };

  const samplePolicy = {
    id: '22222222-2222-4222-8222-222222222222',
    categoryId: sampleCategory.id,
    version: 1,
    questionSchema: {
      fields: [{ name: 'issue_type', type: 'select', required: true }],
    },
    pricingModels: ['fixed-price', 'quote-required'],
  };

  beforeEach(() => {
    mockCategoryRepo = {
      find: vi.fn().mockResolvedValue([sampleCategory]),
      findOne: vi.fn(({ where }) => {
        if (where.id === sampleCategory.id || where.slug === 'electrical') {
          return Promise.resolve(sampleCategory);
        }
        return Promise.resolve(null);
      }),
    };
    mockPolicyRepo = {
      findOne: vi.fn(({ where }) => {
        if (where.categoryId === sampleCategory.id && (where.version === undefined || where.version === 1)) {
          return Promise.resolve(samplePolicy);
        }
        return Promise.resolve(null);
      }),
    };

    catalogService = new CatalogService(mockCategoryRepo, mockPolicyRepo);
  });

  it('listCategories queries visible categories ordered by sortOrder', async () => {
    const result = await catalogService.listCategories();
    expect(result).toEqual([sampleCategory]);
    expect(mockCategoryRepo.find).toHaveBeenCalledWith({
      where: { isHidden: false },
      order: { sortOrder: 'ASC', displayName: 'ASC' },
    });
  });

  it('getCategory resolves by UUID or slug and throws NotFoundException when missing', async () => {
    await expect(catalogService.getCategory(sampleCategory.id)).resolves.toEqual(sampleCategory);
    await expect(catalogService.getCategory('electrical')).resolves.toEqual(sampleCategory);
    await expect(catalogService.getCategory('nonexistent')).rejects.toThrow(NotFoundException);
  });

  it('getCategoryPolicyVersion & getQuestionSchema return the active policy and schema', async () => {
    const policy = await catalogService.getCategoryPolicyVersion(sampleCategory.id);
    expect(policy.version).toBe(1);

    const schema = await catalogService.getQuestionSchema(sampleCategory.id);
    expect(schema).toEqual(samplePolicy.questionSchema);
  });
});
