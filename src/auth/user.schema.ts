import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum Role {
  Customer = 'customer',
  Vendor = 'vendor',
  Rider = 'rider',
}

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ type: String, enum: Role, required: true })
  role: Role;
}

export const UserSchema = SchemaFactory.createForClass(User);
