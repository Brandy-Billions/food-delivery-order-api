import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import { Me, Roles } from '../auth/auth.guard';
import type { CurrentUser } from '../auth/auth.guard';
import { Role } from '../auth/user.schema';
import { PageDto } from '../common/paging';
import { SummaryDto } from '../stores/stores.dto';
import { ChangeStatusDto, ListOrdersDto, PlaceOrderDto } from './orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('orders')
  @Roles(Role.Customer)
  place(@Me() me: CurrentUser, @Body() body: PlaceOrderDto) {
    return this.orders.place(me.id, body);
  }

  @Get('orders')
  list(@Me() me: CurrentUser, @Query() query: ListOrdersDto) {
    return this.orders.list(me, query);
  }

  @Get('orders/available')
  @Roles(Role.Rider)
  available(@Query() query: PageDto) {
    return this.orders.available(query);
  }

  @Get('orders/:id')
  @ApiParam({ name: 'id', type: String })
  get(@Me() me: CurrentUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.orders.get(me, id);
  }

  @Post('orders/:id/claim')
  @HttpCode(200)
  @Roles(Role.Rider)
  @ApiParam({ name: 'id', type: String })
  claim(@Me() me: CurrentUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.orders.claim(me.id, id);
  }

  @Patch('orders/:id/status')
  @ApiParam({ name: 'id', type: String })
  changeStatus(@Me() me: CurrentUser, @Param('id', ParseObjectIdPipe) id: string, @Body() body: ChangeStatusDto) {
    return this.orders.changeStatus(me, id, body.status);
  }

  @Get('stores/:id/summary')
  @Roles(Role.Vendor)
  @ApiParam({ name: 'id', type: String })
  summary(@Me() me: CurrentUser, @Param('id', ParseObjectIdPipe) id: string, @Query() query: SummaryDto) {
    return this.orders.summary(me.id, id, query.days);
  }
}
