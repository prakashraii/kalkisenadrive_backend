import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { UpsertDriverDto } from './dto/upsert-driver.dto';
import { DriversService } from './drivers.service';

@ApiTags('admin-drivers')
@AdminAuth()
@Controller('admin/drivers')
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.drivers.list(query);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.drivers.get(id);
  }

  @Post()
  create(@Body() dto: UpsertDriverDto) {
    return this.drivers.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpsertDriverDto) {
    return this.drivers.update(id, dto);
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string) {
    return this.drivers.review(id, 'APPROVED');
  }

  @Patch(':id/reject')
  reject(@Param('id') id: string) {
    return this.drivers.review(id, 'REJECTED');
  }
}
