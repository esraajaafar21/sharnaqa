import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ShippingService } from './shipping.service.js';
import { Roles } from '../common/decoraters/Roles.decorater.js';
import { enumRoles } from '../common/enums/enumRoles.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/guards.roles.js';
import { CurrentUser } from '../common/decoraters/user.decorater.js';
import { SchedulePickupDto } from './dto/schedule-pickup.dto.js';
import { AdminBoxesQueryDto } from './dto/admin-boxes-query.dto.js';

@Controller('shipping')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ShippingController {
  constructor(
    private readonly shippingService: ShippingService,
  ) {}

  // Parent: View shipping status of their own box.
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

  // Admin: Ship a prepared box.
  @Patch('boxes/:boxId/ship')
  @Roles(enumRoles.ADMIN)
  shipBox(
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.shipBox(boxId);
  }

  // Admin: Mark a shipped box as delivered.
  @Patch('boxes/:boxId/deliver')
  @Roles(enumRoles.ADMIN)
  deliverBox(
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.deliverBox(boxId);
  }



  // Parent: Request pickup.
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

  // Admin: View all pickup requests.
  @Get('pickup-requests')
  @Roles(enumRoles.ADMIN)
  getPickupRequests() {
    return this.shippingService.getPickupRequests();
  }

  // Admin: Schedule pickup.
  @Patch('pickup-requests/:requestId/schedule')
  @Roles(enumRoles.ADMIN)
  schedulePickup(
    @Param('requestId', ParseIntPipe) requestId: number,
    @Body() dto: SchedulePickupDto,
  ) {
    return this.shippingService.schedulePickup(
      requestId,
      dto,
    );
  }

  // Admin: Cancel pickup request.
  @Patch('pickup-requests/:requestId/cancel')
  @Roles(enumRoles.ADMIN)
  cancelPickup(
    @Param('requestId', ParseIntPipe) requestId: number,
  ) {
    return this.shippingService.cancelPickup(requestId);
  }

  // Admin: Confirm box return.
  @Patch('boxes/:boxId/return')
  @Roles(enumRoles.ADMIN)
  returnBox(
    @Param('boxId', ParseIntPipe) boxId: number,
  ) {
    return this.shippingService.returnBox(boxId);
  }
  // Admin: View all clothing boxes.
@Get('boxes')
@Roles(enumRoles.ADMIN)
getAllBoxes(@Query() query: AdminBoxesQueryDto) {
  return this.shippingService.getAllBoxes(query);
}
}