import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { VideosService } from './videos.service';

@ApiTags('app')
@Controller('app/videos')
export class AppVideosController {
  constructor(private readonly videos: VideosService) {}

  @Get()
  @ApiOperation({ summary: 'List published videos (public, no auth)' })
  list() {
    return this.videos.listPublished();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a published video (public, no auth)' })
  get(@Param('id') id: string) {
    return this.videos.getPublished(id);
  }
}
