import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class Store {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  ownerId: Types.ObjectId;

  @Prop({ required: true, index: true })
  name: string;

  @Prop({ default: true })
  isOpen: boolean;
}

@Schema({ timestamps: true, versionKey: false })
export class MenuItem {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  storeId: Types.ObjectId;

  @Prop({ required: true })
  name: string;

  /** Kobo, so prices are always whole numbers. */
  @Prop({ required: true, min: 1 })
  price: number;

  @Prop({ required: true, min: 0 })
  stock: number;
}

export const StoreSchema = SchemaFactory.createForClass(Store);
export const MenuItemSchema = SchemaFactory.createForClass(MenuItem);
