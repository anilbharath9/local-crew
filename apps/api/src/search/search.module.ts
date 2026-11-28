import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServiceListing } from '../catalog/entities/service-listing.entity';
import { ServiceArea } from '../catalog/entities/service-area.entity';
import { GEOCODING_PROVIDER, StubGeocodingProvider } from './geocoding.provider';
import { SearchService } from './search.service';
import { SearchController } from './search.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ServiceListing, ServiceArea])],
  controllers: [SearchController],
  providers: [
    SearchService,
    StubGeocodingProvider,
    {
      provide: GEOCODING_PROVIDER,
      useExisting: StubGeocodingProvider,
    },
  ],
  exports: [SearchService],
})
export class SearchModule {}
