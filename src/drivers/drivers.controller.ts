import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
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

  @Get('stats')
  stats() {
    return this.drivers.stats();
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

  @Post(':id/documents/:kind')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  upload(
    @Param('id') id: string,
    @Param('kind') kind: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string },
  ) {
    return this.drivers.uploadDocument(id, kind, file);
  }
}
