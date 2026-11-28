import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PartnerServiceEnrollment } from '../partner/entities/partner-service-enrollment.entity';
import { ServiceCategory } from './entities/service-category.entity';
import { CategoryPolicyVersion } from './entities/category-policy-version.entity';
import { ServiceListing } from './entities/service-listing.entity';
import { ServiceArea } from './entities/service-area.entity';
import { CatalogService } from './catalog.service';
import { CatalogController } from './catalog.controller';
import { ServiceListingService } from './service-listing.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServiceCategory,
      CategoryPolicyVersion,
      ServiceListing,
      ServiceArea,
      // Registered here for publish gate without importing PartnerModule (avoids cycle).
      PartnerServiceEnrollment,
    ]),
  ],
  controllers: [CatalogController],
  providers: [CatalogService, ServiceListingService],
  exports: [CatalogService, ServiceListingService, TypeOrmModule],
})
export class CatalogModule {}
