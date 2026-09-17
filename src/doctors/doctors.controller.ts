import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateDoctorDto, UpdateDoctorDto } from './dto/doctor.dto';
import { DoctorsService } from './doctors.service';

@ApiTags('admin-doctors')
@AdminAuth()
@Controller('admin/doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.doctors.list(query);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.doctors.get(id);
  }

  @Post()
  create(@Body() dto: CreateDoctorDto) {
    return this.doctors.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDoctorDto) {
    return this.doctors.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.doctors.remove(id);
  }
}
