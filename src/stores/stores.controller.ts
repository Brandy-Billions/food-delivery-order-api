import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import { Me, Public, Roles } from '../auth/auth.guard';
import type { CurrentUser } from '../auth/auth.guard';
import { Role } from '../auth/user.schema';
import { CreateItemDto, CreateStoreDto, ListStoresDto, UpdateItemDto, UpdateStoreDto } from './stores.dto';
import { StoresService } from './stores.service';

@ApiTags('stores')
@ApiBearerAuth()
@Roles(Role.Vendor)
@Controller('stores')
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  @Public()
  @Get()
  list(@Query() query: ListStoresDto) {
    return this.stores.list(query);
  }

  @Public()
  @Get(':id/menu')
  @ApiParam({ name: 'id', type: String })
  menu(@Param('id', ParseObjectIdPipe) id: string) {
    return this.stores.menu(id);
  }

  @Post()
  create(@Me() me: CurrentUser, @Body() body: CreateStoreDto) {
    return this.stores.create(me.id, body);
  }

  @Patch(':id')
  @ApiParam({ name: 'id', type: String })
  update(@Me() me: CurrentUser, @Param('id', ParseObjectIdPipe) id: string, @Body() body: UpdateStoreDto) {
    return this.stores.update(me.id, id, body);
  }

  @Post(':id/items')
  @ApiParam({ name: 'id', type: String })
  addItem(@Me() me: CurrentUser, @Param('id', ParseObjectIdPipe) id: string, @Body() body: CreateItemDto) {
    return this.stores.addItem(me.id, id, body);
  }

  @Patch(':id/items/:itemId')
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'itemId', type: String })
  updateItem(
    @Me() me: CurrentUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('itemId', ParseObjectIdPipe) itemId: string,
    @Body() body: UpdateItemDto,
  ) {
    return this.stores.updateItem(me.id, id, itemId, body);
  }
}
