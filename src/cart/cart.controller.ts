
import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  Req,
  UseGuards,
} from '@nestjs/common';

import { CartService } from './cart.service.js';
import { AddCartItemDto } from './dto/add-cart-item.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Post()
  addToCart(
    @Req() req: any,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cartService.addToCart(req.user.userId, dto);
  }

  @Get()
  getCart(@Req() req: any) {
    return this.cartService.getCart(req.user.userId);
  }

  @Delete(':itemId')
  removeFromCart(
    @Req() req: any,
    @Param('itemId', ParseIntPipe) itemId: number,
  ) {
    return this.cartService.removeFromCart(
      req.user.userId,
      itemId,
    );
  }
}
