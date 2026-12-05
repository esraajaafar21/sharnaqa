import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { AuthenticatedUser } from './jwt.strategy.js';
import { CurrentUser } from '../common/decoraters/user.decorater.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  
@HttpCode(HttpStatus.OK)
@Throttle({ default: { limit: 5, ttl: 60000 } })
login(@Body() dto: LoginDto) {
  return this.authService.login(dto);
}

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(
      dto.refreshToken,
    );
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  logoutAll(@CurrentUser('userId') userId: number) {
    return this.authService.logoutAll(
      userId    );
  }

  @Post('logout-others')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  logoutOthers(@CurrentUser('userId') userId: number,
  @CurrentUser('sessionId') sessionId: number,) {
    return this.authService.logoutOthers(
    userId,
    sessionId    );
  }
}