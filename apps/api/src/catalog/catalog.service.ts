import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, LessThanOrEqual } from 'typeorm';
import * as crypto from 'crypto';
import { ServiceCategory } from './entities/service-category.entity';
import { CategoryPolicyVersion } from './entities/category-policy-version.entity';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(ServiceCategory)
    private readonly categoryRepository: Repository<ServiceCategory>,
    @InjectRepository(CategoryPolicyVersion)
    private readonly policyVersionRepository: Repository<CategoryPolicyVersion>,
  ) {}

  /**
   * List all visible service categories ordered by sort_order (Req 3.1)
   */
  async listCategories(): Promise<ServiceCategory[]> {
    return this.categoryRepository.find({
      where: { isHidden: false },
      order: { sortOrder: 'ASC', displayName: 'ASC' },
    });
  }

  /**
   * Get a single service category by UUID or slug
   */
  async getCategory(idOrSlug: string): Promise<ServiceCategory> {
    const where = UUID_REGEX.test(idOrSlug) ? { id: idOrSlug } : { slug: idOrSlug };
    const category = await this.categoryRepository.findOne({ where });

    if (!category || category.isHidden) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: `Service category '${idOrSlug}' not found`,
        correlationId: crypto.randomUUID(),
      });
    }

    return category;
  }

  /**
   * Get the active (or specified version) policy version for a category (Req 31.2)
   */
  async getCategoryPolicyVersion(
    categoryId: string,
    version?: number,
  ): Promise<CategoryPolicyVersion> {
    if (version !== undefined) {
      const policy = await this.policyVersionRepository.findOne({
        where: { categoryId, version },
      });
      if (!policy) {
        throw new NotFoundException({
          code: 'POLICY_VERSION_NOT_FOUND',
          message: `Policy version ${version} not found for category '${categoryId}'`,
          correlationId: crypto.randomUUID(),
        });
      }
      return policy;
    }

    const now = new Date();
    const policy = await this.policyVersionRepository.findOne({
      where: {
        categoryId,
        effectiveFrom: LessThanOrEqual(now),
        effectiveTo: IsNull(),
      },
      order: { version: 'DESC' },
    });

    if (!policy) {
      throw new NotFoundException({
        code: 'POLICY_VERSION_NOT_FOUND',
        message: `No active policy version found for category '${categoryId}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    return policy;
  }

  /**
   * Get the dynamic question schema JSON for a category
   */
  async getQuestionSchema(
    categoryId: string,
    version?: number,
  ): Promise<Record<string, any>> {
    const policy = await this.getCategoryPolicyVersion(categoryId, version);
    return policy.questionSchema;
  }
}
