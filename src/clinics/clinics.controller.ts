import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { EnrollMemberDto, UpsertClinicDto } from './dto/clinic.dto';
import { ClinicsService } from './clinics.service';

@ApiTags('admin-clinics')
@AdminAuth()
@Controller('admin/clinics')
export class ClinicsController {
  constructor(private readonly clinics: ClinicsService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.clinics.list(query);
  }

  @Get('stats')
  stats() {
    return this.clinics.stats();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.clinics.get(id);
  }

  @Post()
  create(@Body() dto: UpsertClinicDto) {
    return this.clinics.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpsertClinicDto) {
    return this.clinics.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.clinics.remove(id);
  }

  @Get(':id/members')
  members(@Param('id') id: string, @Query() query: PaginationQueryDto) {
    return this.clinics.listMembers(id, query);
  }

  @Post(':id/members')
  enroll(@Param('id') id: string, @Body() dto: EnrollMemberDto) {
    return this.clinics.enroll(id, dto);
  }
}
