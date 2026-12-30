import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { OrderStatus } from './order-status';

/** Name and price are copied in, so a later menu change never alters an old order. */
@Schema({ _id: false })
export class OrderLine {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  menuItemId: Types.ObjectId;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  price: number;

  @Prop({ required: true })
  quantity: number;
}

@Schema({ _id: false })
export class StatusChange {
  @Prop({ type: String, enum: OrderStatus, required: true })
  status: OrderStatus;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  by: Types.ObjectId;

  @Prop({ required: true })
  at: Date;
}

@Schema({ timestamps: true, versionKey: false })
export class Order {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  customerId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  storeId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, default: null })
  riderId: Types.ObjectId | null;

  @Prop({ type: [SchemaFactory.createForClass(OrderLine)], required: true })
  lines: OrderLine[];

  @Prop({ required: true })
  total: number;

  @Prop({ required: true })
  address: string;

  @Prop({ type: String, enum: OrderStatus, required: true })
  status: OrderStatus;

  @Prop({ type: [SchemaFactory.createForClass(StatusChange)], required: true })
  history: StatusChange[];
}

export const OrderSchema = SchemaFactory.createForClass(Order);

// One index for each way orders are listed.
OrderSchema.index({ customerId: 1, _id: -1 });
OrderSchema.index({ storeId: 1, _id: -1 });
OrderSchema.index({ riderId: 1, _id: -1 });
OrderSchema.index({ status: 1, riderId: 1, _id: 1 });
