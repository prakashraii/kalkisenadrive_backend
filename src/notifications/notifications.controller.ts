import { Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { UpsertPushDto } from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

type MemoryFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

@ApiTags('admin-notifications')
@AdminAuth()
@Controller('admin')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('push-campaigns')
  campaigns(@Query() query: PaginationQueryDto) {
    return this.notifications.listCampaigns(query);
  }

  @Post('push-campaigns')
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiBody({ type: UpsertPushDto })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  create(@Body() dto: UpsertPushDto, @UploadedFile() image?: MemoryFile) {
    return this.notifications.createCampaign(dto, image);
  }

  @Post('push-campaigns/:id/send')
  send(@Param('id') id: string) {
    return this.notifications.sendCampaign(id);
  }

  @Get('notifications')
  list(@Query() query: PaginationQueryDto, @CurrentUser() user: { sub: string }) {
    return this.notifications.listAdmin(query, user.sub);
  }

  @Patch('notifications/:id/read')
  read(@Param('id') id: string) {
    return this.notifications.markRead(id);
  }

  @Post('notifications/read-all')
  readAll(@CurrentUser() user: { sub: string }) {
    return this.notifications.markAllRead(user.sub);
  }
}
