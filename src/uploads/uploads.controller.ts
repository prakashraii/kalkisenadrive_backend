import { Body, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { UploadImageDto } from './dto/upload.dto';
import { UploadsService, type MemoryFile } from './uploads.service';

@ApiTags('admin-uploads')
@AdminAuth()
@Controller('admin/uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('image')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadImageDto })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  upload(@UploadedFile() file: MemoryFile, @Body() dto: UploadImageDto) {
    return this.uploads.saveImage(file, dto.folder);
  }
}
