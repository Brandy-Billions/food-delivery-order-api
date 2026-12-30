import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PageDto } from '../common/paging';
import { OrderStatus } from './order-status';

export class OrderLineDto {
  @ApiProperty()
  @IsMongoId()
  menuItemId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;
}

/** No prices here: they are read from the database, never trusted from the client. */
export class PlaceOrderDto {
  @ApiProperty()
  @IsMongoId()
  storeId: string;

  @ApiProperty({ type: [OrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ArrayUnique((line: OrderLineDto) => line?.menuItemId?.toString().toLowerCase(), {
    message: 'Each menu item can only appear once; use quantity instead',
  })
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  items: OrderLineDto[];

  @ApiProperty({ example: '12 Allen Avenue, Ikeja' })
  @IsString()
  @Length(5, 200)
  address: string;
}

export class ChangeStatusDto {
  @ApiProperty({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  status: OrderStatus;
}

export class ListOrdersDto extends PageDto {
  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;
}
