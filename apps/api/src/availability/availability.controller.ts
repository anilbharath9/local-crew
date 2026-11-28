import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AvailabilityService } from './availability.service';
import { GetTimeSlotsQueryDto } from './dto/get-time-slots.dto';
import type { TimeSlot } from './slot-calculation';

@ApiTags('Availability')
@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Get('slots')
  @ApiOperation({
    summary: 'Density-based time slots for a category, location, and date (unauthenticated)',
  })
  @ApiResponse({
    status: 200,
    description: 'Slots never start in the past; duration is 30/60/90 minutes by supply density',
  })
  @ApiResponse({ status: 400, description: 'Invalid date or location' })
  async getTimeSlots(@Query() query: GetTimeSlotsQueryDto): Promise<TimeSlot[]> {
    return this.availabilityService.getTimeSlots({
      category: query.category,
      date: query.date,
      location: {
        lat: query.lat,
        lng: query.lng,
        city: query.city ?? query.location,
        pincode: query.pincode,
        address: query.location,
      },
    });
  }
}
