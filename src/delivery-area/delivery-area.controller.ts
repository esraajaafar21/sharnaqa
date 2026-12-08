import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { DeliveryAreaService } from './delivery-area.service.js';

import { CreateDeliveryAreaDto } from './dto/create-delivery-area.dto.js';
import { UpdateDeliveryAreaDto } from './dto/update-delivery-area.dto.js';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/guards.roles.js';
import { Roles } from '../common/decoraters/Roles.decorater.js';
import { enumRoles } from '../common/enums/enumRoles.js';

@Controller('delivery-areas')
export class DeliveryAreaController {
  constructor(
    private readonly service: DeliveryAreaService,
  ) {}

  // عرض المناطق الفعالة للمستخدم
  @Get()
  @UseGuards(JwtAuthGuard)
  findActive() {
    return this.service.findActive();
  }

  // عرض جميع المناطق للأدمن
  @Get('admin/all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(enumRoles.ADMIN)
  findAll() {
    return this.service.findAll();
  }

  // إضافة منطقة
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(enumRoles.ADMIN)
  create(
    @Body() dto: CreateDeliveryAreaDto,
  ) {
    return this.service.create(dto);
  }

  // تعديل منطقة أو رسومها أو تفعيلها وتعطيلها
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(enumRoles.ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDeliveryAreaDto,
  ) {
    return this.service.update(id, dto);
  }
}