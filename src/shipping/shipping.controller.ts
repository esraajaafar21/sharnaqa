
import {
  Controller,
  Get,
  Patch,
  Post,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { ShippingService } from './shipping.service.js';

import { Roles } from '../common/decoraters/Roles.decorater.js';
import { enumRoles } from '../common/enums/enumRoles.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/guards.roles.js';
import { CurrentUser } from '../common/decoraters/user.decorater.js';

@Controller('shipping')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ShippingController {
  constructor(
    private readonly shippingService: ShippingService,
  ) {}

  // Parent: view shipping status of their own box.
  @Get('boxes/:boxId')
  @Roles(enumRoles.PARENT)
  getBoxShippingStatus(
    @CurrentUser('userId') userId: number,
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.getBoxShippingStatus(
      userId,
      boxId,
    );
  }

  // Admin: ship a prepared box.
  @Patch('boxes/:boxId/ship')
  @Roles(enumRoles.ADMIN)
  shipBox(
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.shipBox(boxId);
  }

  // Parent: request pickup of their delivered box.
  @Post('boxes/:boxId/request-pickup')
  @Roles(enumRoles.PARENT)
  requestPickup(
    @CurrentUser('userId') userId: number,
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.requestPickup(
      userId,
      boxId,
    );
  }

  // Admin: confirm box return.
  @Patch('boxes/:boxId/return')
  @Roles(enumRoles.ADMIN)
  returnBox(
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.returnBox(boxId);
  }
}
