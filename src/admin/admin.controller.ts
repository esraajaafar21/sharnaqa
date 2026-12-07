import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminService } from './admin.service.js';
import { enumRoles } from '../common/enums/enumRoles.js';
import { Roles } from '../common/decoraters/Roles.decorater.js';
import { RolesGuard } from '../common/guards/guards.roles.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@Controller('admin/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(enumRoles.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  getDashboardStats() {
    return this.adminService.getDashboardStats();
  }
}