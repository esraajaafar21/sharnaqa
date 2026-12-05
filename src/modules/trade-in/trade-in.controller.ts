
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

import { TradeInService } from './trade-in.service.js';
import { CreateTradeInDto } from './dto/create-trade-in.dto.js';
import { ApproveTradeInDto } from './dto/approve-trade-in.dto.js';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/guards.roles.js';
import { CurrentUser } from '../../common/decoraters/user.decorater.js';
import { Roles } from '../../common/decoraters/Roles.decorater.js';
import { enumRoles } from '../../common/enums/enumRoles.js';

import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';

const uploadDirectory = join(
  process.cwd(),
  'uploads',
  'trade-in',
);

const allowedMimeTypes: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

@Controller('trade-in')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TradeInController {
  constructor(
    private readonly service: TradeInService,
  ) {}

  @Post()
  @UseInterceptors(
    FilesInterceptor('images', 5, {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          mkdirSync(uploadDirectory, { recursive: true });
          callback(null, uploadDirectory);
        },
        filename: (_req, file, callback) => {
          const extension = allowedMimeTypes[file.mimetype];
          callback(null, `${randomUUID()}${extension}`);
        },
      }),
      limits: {
        files: 5,
        fileSize: 5 * 1024 * 1024,
      },
      fileFilter: (_req, file, callback) => {
        if (!allowedMimeTypes[file.mimetype]) {
          return callback(
            new BadRequestException(
              'Only JPEG, PNG and WEBP images are allowed',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  create(
    @Body() dto: CreateTradeInDto,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException(
        'At least one clothing image is required',
      );
    }

    return this.service.create(dto, user, files);
  }

  @Get('mine')
  findMine(
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.findMine(user);
  }

  @Get()
  @Roles(enumRoles.ADMIN)
  findAll() {
    return this.service.findAll();
  }

  @Post(':id/approve')
  @Roles(enumRoles.ADMIN)
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveTradeInDto,
  ) {
    return this.service.approve(id, dto);
  }

  @Post(':id/reject')
  @Roles(enumRoles.ADMIN)
  reject(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.reject(id);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.findOne(id, user);
  }

  @Delete(':id')
  @Roles(enumRoles.ADMIN)
  remove(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.remove(id);
  }
}
