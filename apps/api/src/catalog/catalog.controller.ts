import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';

@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List all visible service categories (public, anonymous browse)' })
  @ApiResponse({ status: 200, description: 'Returns list of service categories' })
  async listCategories() {
    const categories = await this.catalogService.listCategories();
    return { categories };
  }

  @Get('categories/:id')
  @ApiOperation({ summary: 'Get a service category and its active policy/question schema' })
  @ApiParam({ name: 'id', description: 'Category UUID or slug' })
  @ApiResponse({ status: 200, description: 'Returns category details and active policy version' })
  @ApiResponse({ status: 404, description: 'Category not found' })
  async getCategory(@Param('id') id: string) {
    const category = await this.catalogService.getCategory(id);
    let activePolicy = null;
    try {
      activePolicy = await this.catalogService.getCategoryPolicyVersion(category.id);
    } catch {
      activePolicy = null;
    }

    return {
      category,
      activePolicy,
    };
  }
}
