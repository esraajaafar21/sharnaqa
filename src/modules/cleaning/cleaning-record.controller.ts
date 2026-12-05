
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';

import { CleaningRecordService } from './cleaning-record.service.js';
import { CreateCleaningRecordDto } from './dto/create-cleaning-record.dto.js';

@Controller('cleaning-record')
export class CleaningRecordController {
  constructor(private readonly service: CleaningRecordService) {}

  @Post()
  create(@Body() dto: CreateCleaningRecordDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
