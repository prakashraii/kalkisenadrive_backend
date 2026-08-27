import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { SosService } from './sos.service';

@ApiTags('admin-sos')
@AdminAuth()
@Controller('admin/sos')
export class SosController {
  constructor(private readonly sos: SosService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.sos.list(query);
  }

  @Patch(':id/ack')
  ack(@Param('id') id: string) {
    return this.sos.ack(id);
  }
}
