import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AvailabilityService,
  type AvailabilitySnapshotView,
} from './availability.service';

@ApiTags('Providers')
@Controller('providers')
export class ProvidersAvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Get(':id/availability')
  @ApiOperation({
    summary: 'Provider availability truth label (unauthenticated)',
    description:
      'Returns available | busy | reserved | offline | paused | unknown | stale. ' +
      'Check-in snapshots older than 15 minutes are forced to stale (Req 12.2); clients cannot override the window.',
  })
  @ApiParam({ name: 'id', description: 'Provider (partner) UUID' })
  @ApiResponse({ status: 200, description: 'Truth label with lastUpdatedAt' })
  @ApiResponse({ status: 400, description: 'Invalid provider id' })
  async getAvailability(
    @Param('id', ParseUUIDPipe) providerId: string,
  ): Promise<AvailabilitySnapshotView> {
    // Freshness window is enforced inside the service; no client TTL/now query params.
    return this.availabilityService.getAvailabilitySnapshot(providerId);
  }
}
