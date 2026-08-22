import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('admin-dashboard')
@AdminAuth()
@Controller('admin/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  summary() {
    return this.dashboard.summary();
  }

  @Get('donated-users')
  donated(@Query() query: PaginationQueryDto) {
    return this.dashboard.donatedUsers(query);
  }

  @Get('members')
  members(@Query() query: PaginationQueryDto) {
    return this.dashboard.members(query);
  }
}
