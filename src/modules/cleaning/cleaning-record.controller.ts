
import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';

import { CleaningRecordService } from './cleaning-record.service.js';
import { enumRoles } from '../../common/enums/enumRoles.js';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/guards.roles.js';
import { Roles } from '../../common/decoraters/Roles.decorater.js';
@Controller('cleaning-record')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(enumRoles.ADMIN)
export class CleaningRecordController {
  constructor(
    private readonly service: CleaningRecordService,
  ) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.findOne(id);
  }

  @Patch(':id/complete')
  complete(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.complete(id);
  }
}
