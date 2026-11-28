import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service';
import { SearchProvidersQueryDto, SearchResultPage } from './dto/search-providers.dto';

@ApiTags('Search')
@Controller('search')
export class SearchController {
  constructor(@Inject(SearchService) private readonly searchService: SearchService) {}

  @Get('providers')
  @ApiOperation({
    summary: 'Search published providers by category and location (unauthenticated)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns ranked, paginated provider listings with verification badges and availability freshness — no PII or GPS coordinates',
  })
  @ApiResponse({ status: 400, description: 'Invalid location or pagination cursor' })
  async searchProviders(@Query() query: SearchProvidersQueryDto): Promise<SearchResultPage> {
    return this.searchService.searchProviders({
      category: query.category,
      subcategory: query.subcategory,
      vehicleClass: query.vehicleClass,
      location: {
        lat: query.lat,
        lng: query.lng,
        city: query.city,
        area: query.area,
        pincode: query.pincode,
        address: query.address,
      },
      radiusKm: query.radiusKm,
      priceBand: query.priceBand,
      minRating: query.minRating,
      verifiedOnly: query.verifiedOnly,
      language: query.language,
      cursor: query.cursor,
      limit: query.limit,
    });
  }
}
