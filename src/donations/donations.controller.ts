import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateDonationDto } from './dto/create-donation.dto';
import { DonationsService } from './donations.service';

@ApiTags('admin-donations')
@AdminAuth()
@Controller('admin/donations')
export class DonationsController {
  constructor(private readonly donations: DonationsService) {}

  @Get()
  list(@Query() query: PaginationQueryDto & { type?: string }) {
    return this.donations.list(query);
  }

  @Get('stats')
  stats(@Query('type') type?: string) {
    return this.donations.stats(type);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.donations.get(id);
  }

  @Post()
  create(@Body() dto: CreateDonationDto) {
    return this.donations.create(dto);
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string) {
    return this.donations.approve(id);
  }

  @Patch(':id/reject')
  reject(@Param('id') id: string) {
    return this.donations.reject(id);
  }
}
