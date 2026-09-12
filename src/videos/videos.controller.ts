import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { UpdateVideoDto, UploadVideoDto, UpsertVideoDto } from './dto/video.dto';
import { VideosService } from './videos.service';

type MemoryFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

const uploadInterceptor = FileFieldsInterceptor(
  [
    { name: 'file', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ],
  {
    storage: memoryStorage(),
    limits: { fileSize: 200 * 1024 * 1024 },
  },
);

@ApiTags('admin-videos')
@AdminAuth()
@Controller('admin/videos')
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.videos.list(query);
  }

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(uploadInterceptor)
  createUpload(
    @Body() dto: UploadVideoDto,
    @UploadedFiles() files: { file?: MemoryFile[]; thumbnail?: MemoryFile[] },
  ) {
    return this.videos.createWithFile(dto, files?.file?.[0], files?.thumbnail?.[0]);
  }

  @Post(':id/upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(uploadInterceptor)
  updateUpload(
    @Param('id') id: string,
    @Body() dto: UploadVideoDto,
    @UploadedFiles() files: { file?: MemoryFile[]; thumbnail?: MemoryFile[] },
  ) {
    return this.videos.updateWithFile(id, dto, files?.file?.[0], files?.thumbnail?.[0]);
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
  update(@Param('id') id: string, @Body() dto: UpdateVideoDto) {
    return this.videos.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.videos.remove(id);
  }
}
