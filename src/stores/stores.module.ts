import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StoresController } from './stores.controller';
import { MenuItem, MenuItemSchema, Store, StoreSchema } from './stores.schema';
import { StoresService } from './stores.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Store.name, schema: StoreSchema },
      { name: MenuItem.name, schema: MenuItemSchema },
    ]),
  ],
  controllers: [StoresController],
  providers: [StoresService],
  exports: [StoresService, MongooseModule],
})
export class StoresModule {}
