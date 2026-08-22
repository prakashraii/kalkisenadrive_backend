import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { UpsertVideoDto } from './dto/video.dto';
import { VideosService } from './videos.service';

@ApiTags('admin-videos')
@AdminAuth()
@Controller('admin/videos')
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.videos.list(query);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.videos.get(id);
  }

  @Post()
  create(@Body() dto: UpsertVideoDto) {
    return this.videos.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpsertVideoDto) {
    return this.videos.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.videos.remove(id);
  }
}
