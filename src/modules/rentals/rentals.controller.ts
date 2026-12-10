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
import { JwtAuthGuard } from '../../auth/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/guards.roles.js';
import { RentalsService } from './rentals.service.js';
import {
  AdminCreateRentalDto,
  CreateRentalDto,
  RentalQueryDto,
} from './dto/rental.dto.js';
import { CurrentUser } from '../../common/decoraters/user.decorater.js';
import { enumRoles } from '../../common/enums/enumRoles.js';
import { Roles } from '../../common/decoraters/Roles.decorater.js';
import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';
@Controller('rentals')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RentalsController {
  constructor(private readonly service: RentalsService) {}

  // parent: rentals are booked through the cart, this always returns 400
  @Post()
  create(@Body() dto: CreateRentalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(dto, user);
  }

  // admin: book a rental for a customer who pays in the store
  @Post('admin')
  @Roles(enumRoles.ADMIN)
  createForCustomer(@Body() dto: AdminCreateRentalDto) {
    return this.service.createForCustomer(dto);
  }

  @Get('mine')
  mine(@Query() query: RentalQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.findMine(user, query);
  }

  // owner or admin: ownership is enforced inside the service
  @Patch(':id/cancel')
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.cancel(id, user);
  }

  // admin only
  @Get()
  @Roles(enumRoles.ADMIN)
  findAll(@Query() query: RentalQueryDto) {
    return this.service.findAll(query);
  }

  @Patch(':id/activate')
  @Roles(enumRoles.ADMIN)
  activate(@Param('id', ParseIntPipe) id: number) {
    return this.service.activate(id);
  }

  @Patch(':id/return')
  @Roles(enumRoles.ADMIN)
  returnRental(@Param('id', ParseIntPipe) id: number) {
    return this.service.returnRental(id);
  }
}
