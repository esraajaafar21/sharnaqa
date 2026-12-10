import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard.js';
import { Roles } from '../../common/decoraters/Roles.decorater.js';
import { CatalogService } from './catalog.service.js';
import { CreatePlanDto, UpdatePlanDto } from './dto/plan.dto.js';
import {
  BrowseItemsDto,
  CatalogModeDto,
} from '../clothing-item/dto/browse-items.dto.js';
import { RolesGuard } from '../../common/guards/guards.roles.js';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { enumRoles } from '../../common/enums/enumRoles.js';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly service: CatalogService) {}

  // public
  @Get('plans')
  plans() {
    return this.service.listPlans();
  }

  // Admin: every plan, including inactive ones
  @Get('plans/admin/all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(enumRoles.ADMIN)
  allPlans(@Query() query: PaginationDto) {
    return this.service.listAllPlans(query);
  }

  @Get('items')
  items(@Query() query: BrowseItemsDto) {
    return this.service.browseItems(query);
  }

  @Get('items/:id')
  item(@Param('id', ParseIntPipe) id: number) {
    return this.service.getItem(id);
  }

  @Get('items/:id/availability')
  availability(@Param('id', ParseIntPipe) id: number) {
    return this.service.getAvailability(id);
  }

  @Get('facets')
  facets(@Query() query: CatalogModeDto) {
    return this.service.getFacets(query.mode);
  }

  // Admin: Create Plan
@Post('plans')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(enumRoles.ADMIN)
createPlan(@Body() dto: CreatePlanDto) {
  return this.service.createPlan(dto);
}

// Admin: Update Plan
@Patch('plans/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(enumRoles.ADMIN)
updatePlan(
  @Param('id', ParseIntPipe) id: number,
  @Body() dto: UpdatePlanDto,
) {
  return this.service.updatePlan(id, dto);
}

// Admin: Deactivate Plan
@Delete('plans/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(enumRoles.ADMIN)
deactivate(@Param('id', ParseIntPipe) id: number) {
  return this.service.deactivatePlan(id);
}}
