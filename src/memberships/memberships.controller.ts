import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateMembershipDto, UpsertPlanDto } from './dto/membership.dto';
import { MembershipsService } from './memberships.service';

@ApiTags('admin-memberships')
@AdminAuth()
@Controller('admin')
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get('membership-plans')
  plans() {
    return this.memberships.listPlans();
  }

  @Post('membership-plans')
  createPlan(@Body() dto: UpsertPlanDto) {
    return this.memberships.createPlan(dto);
  }

  @Patch('membership-plans/:id')
  updatePlan(@Param('id') id: string, @Body() dto: UpsertPlanDto) {
    return this.memberships.updatePlan(id, dto);
  }

  @Get('memberships')
  list(@Query() query: PaginationQueryDto) {
    return this.memberships.list(query);
  }

  @Get('memberships/stats')
  stats() {
    return this.memberships.stats();
  }

  @Get('memberships/:id')
  get(@Param('id') id: string) {
    return this.memberships.get(id);
  }

  @Post('memberships')
  create(@Body() dto: CreateMembershipDto) {
    return this.memberships.create(dto);
  }
}
