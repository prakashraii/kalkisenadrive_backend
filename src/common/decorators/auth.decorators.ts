import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from './roles.decorator';

export function AdminAuth() {
  return applyDecorators(ApiBearerAuth(), Roles('ADMIN'), UseGuards(JwtAuthGuard, RolesGuard));
}

export function UserAuth() {
  return applyDecorators(ApiBearerAuth(), Roles('USER'), UseGuards(JwtAuthGuard, RolesGuard));
}

export function DoctorAuth() {
  return applyDecorators(ApiBearerAuth(), Roles('DOCTOR'), UseGuards(JwtAuthGuard, RolesGuard));
}
