import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { UpsertPushDto } from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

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
  create(@Body() dto: UpsertPushDto) {
    return this.notifications.createCampaign(dto);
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
