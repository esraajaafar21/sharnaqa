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
import { ExchangesService } from './exchanges.service.js';
import { CreateExchangeDto } from './dto/create-exchange.dto.js';
import {
  AdminExchangesQueryDto,
  CompleteExchangeDto,
} from './dto/admin-exchange.dto.js';
import { Roles } from '../common/decoraters/Roles.decorater.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/guards.roles.js';
import { enumRoles } from '../common/enums/enumRoles.js';
import { CurrentUser } from '../common/decoraters/user.decorater.js';

@Controller('exchanges')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ExchangesController {
  constructor(
    private readonly exchangesService: ExchangesService,
  ) {}

  // Submit a new size exchange request
  @Post()
  @Roles(enumRoles.PARENT)
  create(
    @CurrentUser('userId') userId: number,
    @Body() dto: CreateExchangeDto,
  ) {
    return this.exchangesService.create(
      userId,
      dto,
    );
  }

  // Admin: all exchange requests, paginated
  @Get('admin/all')
  @Roles(enumRoles.ADMIN)
  findAllForAdmin(@Query() query: AdminExchangesQueryDto) {
    return this.exchangesService.findAllForAdmin(query);
  }

  // Admin: PENDING -> APPROVED
  @Patch(':id/approve')
  @Roles(enumRoles.ADMIN)
  approve(@Param('id', ParseIntPipe) exchangeId: number) {
    return this.exchangesService.approve(exchangeId);
  }

  // Admin: PENDING -> REJECTED
  @Patch(':id/reject')
  @Roles(enumRoles.ADMIN)
  reject(@Param('id', ParseIntPipe) exchangeId: number) {
    return this.exchangesService.reject(exchangeId);
  }

  // Admin: APPROVED -> COMPLETED
  @Patch(':id/complete')
  @Roles(enumRoles.ADMIN)
  complete(
    @Param('id', ParseIntPipe) exchangeId: number,
    @Body() dto: CompleteExchangeDto,
  ) {
    return this.exchangesService.complete(exchangeId, dto);
  }

  // Get all exchange requests of the current user
  @Get()
  @Roles(enumRoles.PARENT)
  findAll(
    @CurrentUser('userId') userId: number,
  ) {
    return this.exchangesService.findAll(userId);
  }

  // Get a specific exchange request
  @Get(':id')
  @Roles(enumRoles.PARENT)
  findOne(
    @CurrentUser('userId') userId: number,
    @Param('id', ParseIntPipe) exchangeId: number,
  ) {
    return this.exchangesService.findOne(
      userId,
      exchangeId,
    );
  }

  // Cancel an exchange request
  @Patch(':id/cancel')
  @Roles(enumRoles.PARENT)
  cancel(
    @CurrentUser('userId') userId: number,
    @Param('id', ParseIntPipe) exchangeId: number,
  ) {
    return this.exchangesService.cancel(
      userId,
      exchangeId,
    );
  }
}