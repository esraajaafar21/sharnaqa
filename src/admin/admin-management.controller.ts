import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminManagementService } from './admin-management.service.js';
import { enumRoles } from '../common/enums/enumRoles.js';
import { Roles } from '../common/decoraters/Roles.decorater.js';
import { RolesGuard } from '../common/guards/guards.roles.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CreateAdminDto } from './dto/create-admin.dto.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import {
  AdminPurchasesQueryDto,
  AdminSearchQueryDto,
  AdminSubscriptionsQueryDto,
  AdminTradeInsQueryDto,
  AvailableItemsQueryDto,
  UpdatePurchaseStatusDto,
} from './dto/admin-query.dto.js';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(enumRoles.ADMIN)
export class AdminManagementController {
  constructor(private readonly service: AdminManagementService) {}

  @Get('users')
  users(@Query() query: AdminSearchQueryDto) {
    return this.service.listUsers(query);
  }

  @Get('children')
  children(@Query() query: AdminSearchQueryDto) {
    return this.service.listChildren(query);
  }

  @Get('subscriptions')
  subscriptions(@Query() query: AdminSubscriptionsQueryDto) {
    return this.service.listSubscriptions(query);
  }

  @Get('purchases')
  purchases(@Query() query: AdminPurchasesQueryDto) {
    return this.service.listPurchases(query);
  }

  @Patch('purchases/:id/status')
  updatePurchaseStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePurchaseStatusDto,
  ) {
    return this.service.updatePurchaseStatus(id, dto.status);
  }

  @Get('team')
  team(@Query() query: PaginationDto) {
    return this.service.listTeam(query);
  }

  @Post('team')
  createTeamMember(@Body() dto: CreateAdminDto) {
    return this.service.createTeamMember(dto);
  }

  @Get('trade-ins')
  tradeIns(@Query() query: AdminTradeInsQueryDto) {
    return this.service.listTradeIns(query);
  }

  @Get('available-items')
  availableItems(@Query() query: AvailableItemsQueryDto) {
    return this.service.listAvailableItems(query);
  }
}
