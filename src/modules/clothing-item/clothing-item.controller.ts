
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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, extname } from 'node:path';

import { ClothingItemService } from './clothing-item.service.js';
import {
  CreateClothingItemDto,
  UpdateClothingItemDto,
} from './dto/create-clothing-item.dto.js';
import { ItemQueryDto } from './dto/item-query.dto.js';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/guards.roles.js';
import { Roles } from '../../common/decoraters/Roles.decorater.js';
import { enumRoles } from '../../common/enums/enumRoles.js';

const uploadDirectory = join(process.cwd(), 'uploads', 'clothing-item');

@Controller('clothing-item')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClothingItemController {
  constructor(
    private readonly service: ClothingItemService,
  ) {}

  @Post()
  @Roles(enumRoles.ADMIN)
  create(@Body() dto: CreateClothingItemDto) {
    return this.service.create(dto);
  }

  @Post(':id/images')
  @Roles(enumRoles.ADMIN)
  @UseInterceptors(
    FilesInterceptor('images', 5, {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          mkdirSync(uploadDirectory, { recursive: true });
          callback(null, uploadDirectory);
        },
        filename: (_req, file, callback) => {
          const extension = extname(file.originalname).toLowerCase();
          callback(null, `${randomUUID()}${extension}`);
        },
      }),
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
      fileFilter: (_req, file, callback) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
        ];

        if (!allowedTypes.includes(file.mimetype)) {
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
  uploadImages(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.service.uploadImages(id, files ?? []);
  }

  @Get()
  @Roles(enumRoles.PARENT, enumRoles.ADMIN)
  findAll(@Query() query: ItemQueryDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @Roles(enumRoles.PARENT, enumRoles.ADMIN)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @Roles(enumRoles.ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateClothingItemDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id/images/:imageId')
  @Roles(enumRoles.ADMIN)
  removeImage(
    @Param('id', ParseIntPipe) id: number,
    @Param('imageId', ParseIntPipe) imageId: number,
  ) {
    return this.service.removeImage(id, imageId);
  }

  @Delete(':id')
  @Roles(enumRoles.ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
