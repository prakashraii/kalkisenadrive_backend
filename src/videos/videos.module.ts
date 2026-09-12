import { Module } from '@nestjs/common';
import { AppVideosController } from './app-videos.controller';
import { VideosController } from './videos.controller';
import { VideosService } from './videos.service';

@Module({
  controllers: [VideosController, AppVideosController],
  providers: [VideosService],
  exports: [VideosService],
})
export class VideosModule {}
