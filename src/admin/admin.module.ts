import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { AdminManagementController } from './admin-management.controller.js';
import { AdminManagementService } from './admin-management.service.js';

@Module({
  controllers: [AdminController, AdminManagementController],
  providers: [AdminService, AdminManagementService],
})
export class AdminModule {}
